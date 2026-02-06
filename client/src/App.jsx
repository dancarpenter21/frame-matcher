import { useState, useEffect, useRef } from 'react';
import './App.css';

const API_base = 'http://localhost:8000';

function App() {
    // Video State: { id: 1|2, fileId: str, metadata: obj, status: 'idle'|'uploading'|'ready', framesBaseUrl: str, currentFrame: 0 }
    const [video1, setVideo1] = useState({ id: 1, status: 'idle', currentFrame: 0 });
    const [video2, setVideo2] = useState({ id: 2, status: 'idle', currentFrame: 0 });
    const [isPlaying, setIsPlaying] = useState(false);

    // FPS Normalization State
    const [showFpsModal, setShowFpsModal] = useState(false);
    const [targetFps, setTargetFps] = useState(30);

    const timerRef = useRef(null);

    // --- Upload Handlers ---

    const handleDrop = async (e, setVideoState) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('video/')) {
            setVideoState(prev => ({ ...prev, status: 'uploading' }));

            const formData = new FormData();
            formData.append('file', file);

            try {
                const res = await fetch(`${API_base}/upload`, {
                    method: 'POST',
                    body: formData,
                });
                const metadata = await res.json();
                setVideoState(prev => ({
                    ...prev,
                    status: 'uploaded',
                    metadata,
                    fileId: metadata.file_id
                }));
            } catch (err) {
                console.error(err);
                setVideoState(prev => ({ ...prev, status: 'error' }));
            }
        }
    };

    const handleDragOver = (e) => e.preventDefault();

    // --- FPS Normalization & Extraction Logic ---

    useEffect(() => {
        if (video1.status === 'uploaded' && video2.status === 'uploaded') {
            if (video1.metadata.fps !== video2.metadata.fps) {
                setShowFpsModal(true);
                setTargetFps(Math.max(video1.metadata.fps, video2.metadata.fps)); // Default to higher FPS
            } else {
                // Auto start extraction if FPS matches
                startExtraction(video1.metadata.fps);
            }
        }
    }, [video1.status, video2.status]);

    const startExtraction = async (fps) => {
        setShowFpsModal(false);

        const extract = async (video, setVideo) => {
            setVideo(prev => ({ ...prev, status: 'extracting' }));
            const res = await fetch(`${API_base}/extract`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_id: video.fileId, target_fps: fps })
            });
            const data = await res.json();
            const framesBaseUrl = `${API_base}${data.frames_url_pattern}`;

            // Simulating processing wait (since we don't have socket/polling yet)
            // In reality, we'd poll status. For now, wait 2s per 5s of video approx?
            // Let's just wait a fixed 2 seconds for this demo as videos are likely short
            setTimeout(() => {
                setVideo(prev => ({
                    ...prev,
                    status: 'ready',
                    framesBaseUrl,
                    totalFrames: Math.floor(video.metadata.duration * fps),
                    fps: fps
                }));
            }, 3000);
        };

        extract(video1, setVideo1);
        extract(video2, setVideo2);
    };

    // --- Playback Logic ---

    const togglePlay = () => setIsPlaying(!isPlaying);

    useEffect(() => {
        if (isPlaying) {
            // Use the FPS of the videos (assumed equal now)
            const fps = video1.fps || 30;
            const interval = 1000 / fps;

            timerRef.current = setInterval(() => {
                setVideo1(prev => {
                    if (prev.status !== 'ready') return prev;
                    const nextFrame = (prev.currentFrame + 1) % prev.totalFrames;
                    return { ...prev, currentFrame: nextFrame };
                });
                setVideo2(prev => {
                    if (prev.status !== 'ready') return prev;
                    const nextFrame = (prev.currentFrame + 1) % prev.totalFrames;
                    return { ...prev, currentFrame: nextFrame };
                });
            }, interval);
        } else {
            clearInterval(timerRef.current);
        }
        return () => clearInterval(timerRef.current);
    }, [isPlaying, video1.fps]); // Dependency on FPS ensures restart if it changes

    const stepFrame = (direction) => {
        setIsPlaying(false);
        const updateFrame = (prev) => {
            if (prev.status !== 'ready') return prev;
            let nextFrame = prev.currentFrame + direction;
            if (nextFrame < 0) nextFrame = prev.totalFrames - 1;
            if (nextFrame >= prev.totalFrames) nextFrame = 0;
            return { ...prev, currentFrame: nextFrame };
        };
        setVideo1(prev => updateFrame(prev));
        setVideo2(prev => updateFrame(prev));
    };

    const handleSeek = (e) => {
        const percent = parseFloat(e.target.value);
        setIsPlaying(false);

        // Sync both videos to percentage
        const syncFrame = (video, setVideo) => {
            if (video.status !== 'ready') return;
            const frame = Math.floor((percent / 100) * video.totalFrames);
            setVideo(prev => ({ ...prev, currentFrame: frame }));
        };
        syncFrame(video1, setVideo1);
        syncFrame(video2, setVideo2);
    };

    // --- Helpers to generate image URL ---
    const getFrameUrl = (video) => {
        if (video.status !== 'ready') return null;
        // pattern is .../frame_%05d.jpg
        const frameNum = video.currentFrame + 1; // 1-based index for files usually
        const frameStr = frameNum.toString().padStart(5, '0');
        return video.framesBaseUrl.replace('%05d', frameStr);
    };

    return (
        <div className="app-container">
            <header>
                <h1>Frame Matcher (Exact Mode)</h1>
            </header>

            <div className="video-container">
                {[
                    { state: video1, setter: setVideo1, label: "Video 1" },
                    { state: video2, setter: setVideo2, label: "Video 2" }
                ].map(({ state, setter, label }, idx) => (
                    <div
                        key={idx}
                        className="video-pane"
                        onDrop={(e) => handleDrop(e, setter)}
                        onDragOver={handleDragOver}
                    >
                        {state.status === 'ready' ? (
                            <img
                                src={getFrameUrl(state)}
                                className="video-element"
                                alt="Frame"
                                draggable="false"
                            />
                        ) : (
                            <div className="drop-placeholder">
                                <p>{label}</p>
                                <p className="status-text">Status: {state.status}</p>
                                {state.metadata && (
                                    <small>FPS: {state.metadata.fps.toFixed(2)}</small>
                                )}
                            </div>
                        )}
                        <div className="frame-counter">
                            Frame: {state.currentFrame}
                        </div>
                    </div>
                ))}
            </div>

            {/* FPS Mismatch Modal */}
            {showFpsModal && (
                <div className="modal-overlay">
                    <div className="modal">
                        <h3>Framerate Mismatch</h3>
                        <p>Video 1: {video1.metadata.fps.toFixed(2)} fps</p>
                        <p>Video 2: {video2.metadata.fps.toFixed(2)} fps</p>
                        <p>Select target framerate for normalization:</p>
                        <div className="modal-actions">
                            <button onClick={() => startExtraction(video1.metadata.fps)}>
                                Use {video1.metadata.fps.toFixed(2)} fps
                            </button>
                            <button onClick={() => startExtraction(video2.metadata.fps)}>
                                Use {video2.metadata.fps.toFixed(2)} fps
                            </button>
                            <button onClick={() => startExtraction(30)}>
                                Force 30 fps
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div className="controls">
                <button onClick={() => stepFrame(-1)} className="control-btn">{'<'} Prev</button>
                <button onClick={togglePlay} className="play-btn">
                    {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button onClick={() => stepFrame(1)} className="control-btn">Next {'>'}</button>

                <input
                    type="range"
                    min="0"
                    max="100"
                    defaultValue="0"
                    onChange={handleSeek}
                    className="scrubber"
                />
                <span className="time-display">
                    {video1.status === 'ready' ?
                        `${video1.currentFrame} / ${video1.totalFrames} f` : '--'}
                </span>
            </div>
        </div>
    );
}

export default App;
