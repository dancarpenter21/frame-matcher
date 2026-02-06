# frame-matcher
Frame matcher for video editing

 Python-based web app for matching frames in video. Provide two videos of the same scene, like missing frames from a corrupted file, and it will find the best matches for each frame. Once two video files are uploaded, it will extract frames from both videos and display them in a carousel style interface. The user can then select the best matches for each frame and download the corrected video. Application will make best guesses on an initial pass, but the user can override any selection.

# Deployment
 Uses docker compose to deploy the application front and back end services.

# Development on WSL (Windows Subsystem for Linux)
For the best experience (performance and compatibility), it is recommended to run this project inside WSL 2.

## Option 1: Use an Existing Instance
If you already have a distro (like `Ubuntu`), simply clone this repo into your home directory there (e.g., `~/frame-matcher`).

## Option 2: Create a Dedicated Instance
To create a fresh WSL instance for this project:

1.  **List available distros online**:
    ```powershell
    wsl --list --online
    ```
2.  **Install a new instance**:
    ```powershell
    wsl --install -d Ubuntu-22.04
    ```
    *Note: A new terminal window will open. You will be asked to create a UNIX username and password.*

3.  **Move Project to WSL**:
    -   In your new WSL terminal, create a directory:
        ```bash
        mkdir -p ~/projects/frame-matcher
        ```
    -   From PowerShell (in this project folder), copy files to the WSL instance:
        ```powershell
        cp -r . \\wsl.localhost\Ubuntu-22.04\home\<your-username>\projects\frame-matcher
        ```
    -   *Replace `<your-username>` with the username you created in step 2.*

4.  **Running**:
    -   Open the folder in WSL: `cd ~/projects/frame-matcher && code .`
    -   Run database/app as usual with `docker compose up --build`.