
import cv2
import json
from pathlib import Path

BASE_DIR = Path(__file__).parent
VIDEO_PATH = BASE_DIR / "parking_sample.webm"
SLOTS_PATH = BASE_DIR / "parking_slots.json"
DATASET_DIR = BASE_DIR / "video_dataset"

with open(SLOTS_PATH) as f:
    slots = json.load(f)

cap = cv2.VideoCapture(str(VIDEO_PATH))

if not cap.isOpened():
    print("Cannot open video")
    exit()

frame = None
slot_index = 0
paused = False
saved_images = []

print("""
PARKVIEW DATASET COLLECTION

SPACE = Pause / Resume
N = Next slot
F = Save as FREE
B = Save as BUSY
U = Undo last image
ENTER = Next video frame (while paused)
Q = Quit
""")

while True:

    if not paused or frame is None:
        success, frame = cap.read()
        if not success:
            print("Video ended. Press Q to quit.")
            break

    slot = slots[slot_index]

    x, y, w, h = slot["x"], slot["y"], slot["w"], slot["h"]

    padding = 30
    x1 = max(0, x - padding)
    y1 = max(0, y - padding)
    x2 = min(frame.shape[1], x + w + padding)
    y2 = min(frame.shape[0], y + h + padding)

    crop = frame[y1:y2, x1:x2]

    display = frame.copy()

    for i, s in enumerate(slots):
        color = (0, 255, 255) if i == slot_index else (255, 0, 0)
        cv2.rectangle(
            display,
            (s["x"], s["y"]),
            (s["x"] + s["w"], s["y"] + s["h"]),
            color,
            2
        )
        cv2.putText(
            display,
            s["id"],
            (s["x"], max(s["y"] - 5, 20)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            color,
            1
        )

    cv2.putText(
        display,
        f"Current slot: {slot['id']}",
        (30, 40),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.8,
        (0, 255, 255),
        2
    )

    cv2.imshow("All Parking Slots", display)
    cv2.imshow("Selected Slot Crop", crop)

    key = cv2.waitKey(0 if paused else 30) & 0xFF

    if key == ord(" "):
        paused = not paused

    elif key == ord("n"):
        slot_index = (slot_index + 1) % len(slots)

    elif key == 13 and paused:
        success, frame = cap.read()
        if not success:
            print("Video ended")
            break

    elif key == ord("f") or key == ord("b"):

        label = "free" if key == ord("f") else "busy"
        folder = DATASET_DIR / label
        folder.mkdir(parents=True, exist_ok=True)

        existing = len(list(folder.glob("*.jpg")))
        filename = f"{slot['id']}_{label}_{existing + 1}.jpg"
        path = folder / filename

        cv2.imwrite(str(path), crop)
        saved_images.append(path)

        print(f"Saved {slot['id']} as {label.upper()}")

    elif key == ord("u"):
        if saved_images:
            last = saved_images.pop()
            if last.exists():
                last.unlink()
            print("Last image removed")

    elif key == ord("q"):
        break

cap.release()
cv2.destroyAllWindows()

print("Total images saved this session:", len(saved_images))
