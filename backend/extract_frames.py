
import cv2
from pathlib import Path

BASE_DIR = Path(__file__).parent
VIDEO_PATH = BASE_DIR / "parking_sample.webm"
OUTPUT_DIR = BASE_DIR / "training_frames"

OUTPUT_DIR.mkdir(exist_ok=True)

cap = cv2.VideoCapture(str(VIDEO_PATH))

if not cap.isOpened():
    print("Cannot open video")
    exit()

fps = cap.get(cv2.CAP_PROP_FPS)
duration = cap.get(cv2.CAP_PROP_FRAME_COUNT) / fps

interval = 5  # Extract one frame every 5 seconds

print("Extracting frames...")
print("Video duration:", round(duration), "seconds")

for second in range(0, int(duration), interval):

    cap.set(cv2.CAP_PROP_POS_MSEC, second * 1000)
    success, frame = cap.read()

    if success:
        filename = OUTPUT_DIR / f"frame_{second:03d}.jpg"
        cv2.imwrite(str(filename), frame)
        print("Saved:", filename.name)

cap.release()

print("\nFrame extraction complete!")
print("Frames saved in:", OUTPUT_DIR)
