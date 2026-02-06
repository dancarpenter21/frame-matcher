import os
import shutil
import uuid
import ffmpeg
from typing import List
from fastapi import FastAPI, UploadFile, File, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI()

# Mount static files to serve extracted frames
os.makedirs("static/uploads", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class VideoMetadata(BaseModel):
    file_id: str
    filename: str
    fps: float
    duration: float
    total_frames: int
    width: int
    height: int

class ExtractionRequest(BaseModel):
    file_id: str
    target_fps: float

@app.get("/")
def read_root():
    return {"Hello": "Frame Matcher"}

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/upload", response_model=VideoMetadata)
async def upload_video(file: UploadFile = File(...)):
    file_id = str(uuid.uuid4())
    upload_dir = f"static/uploads/{file_id}"
    os.makedirs(upload_dir, exist_ok=True)
    
    file_path = f"{upload_dir}/source.mp4"
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Probe metadata
    try:
        probe = ffmpeg.probe(file_path)
        video_stream = next((stream for stream in probe['streams'] if stream['codec_type'] == 'video'), None)
        if not video_stream:
            raise HTTPException(status_code=400, detail="No video stream found")
            
        # Parse FPS (often returned as "30000/1001" string)
        fps_str = video_stream.get('r_frame_rate', '30/1')
        num, den = map(int, fps_str.split('/'))
        fps = num / den if den != 0 else 0
        
        duration = float(video_stream.get('duration', 0))
        width = int(video_stream.get('width', 0))
        height = int(video_stream.get('height', 0))
        total_frames = int(video_stream.get('nb_frames', 0)) or int(duration * fps)

        return VideoMetadata(
            file_id=file_id,
            filename=file.filename,
            fps=fps,
            duration=duration,
            total_frames=total_frames,
            width=width,
            height=height
        )
    except ffmpeg.Error as e:
        shutil.rmtree(upload_dir) # Cleanup
        print(e.stderr)
        raise HTTPException(status_code=500, detail="FFMPEG probe failed")

@app.post("/extract")
async def extract_frames(request: ExtractionRequest, background_tasks: BackgroundTasks):
    file_id = request.file_id
    target_fps = request.target_fps
    
    source_path = f"static/uploads/{file_id}/source.mp4"
    output_pattern = f"static/uploads/{file_id}/frame_%05d.jpg"
    
    if not os.path.exists(source_path):
        raise HTTPException(status_code=404, detail="Video file not found")

    # Run extraction in background to not block
    # Note: For simplicity in this scaffold, we're assuming success. 
    # Real app would need job status polling.
    background_tasks.add_task(run_extraction, source_path, output_pattern, target_fps)
    
    return {"status": "processing", "file_id": file_id, "frames_url_pattern": f"/static/uploads/{file_id}/frame_%05d.jpg"}

def run_extraction(input_path, output_pattern, fps):
    try:
        (
            ffmpeg
            .input(input_path)
            .filter('fps', fps=fps)
            .output(output_pattern, qscale=2) # qscale 2 = high quality jpg
            .overwrite_output()
            .run(quiet=True)
        )
        print(f"Extraction complete for {input_path}")
    except ffmpeg.Error as e:
        print(f"Extraction failed: {e.stderr}")
