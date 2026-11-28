
import cv2
import json
from pathlib import Path

BASE_DIR = Path(__file__).parent
FRAME_DIR = BASE_DIR / "training_frames"
SLOTS_PATH = BASE_DIR / "parking_slots.json"
DATA_DIR = BASE_DIR / "training_data"

FREE_DIR = DATA_DIR / "free"
BUSY_DIR = DATA_DIR / "busy"

FREE_DIR.mkdir(parents=True, exist_ok=True)
BUSY_DIR.mkdir(parents=True, exist_ok=True)

with open(SLOTS_PATH, "r") as f:
    slots = json.load(f)

# Use only the first 24 extracted frames
frames = sorted(FRAME_DIR.glob("*.jpg"))[:24]

if not frames:
    print("No frames found!")
    exit()

samples = []

for frame_path in frames:
    frame = cv2.imread(str(frame_path))

    if frame is None:
        continue

    for slot in slots:
        x, y = slot["x"], slot["y"]
        w, h = slot["w"], slot["h"]

        crop = frame[y:y+h, x:x+w]

        if crop.size > 0:
            samples.append((frame_path.stem, slot["id"], crop))

print("Total crops to inspect:", len(samples))
print("\nF = FREE | B = BUSY | S = SKIP | Q = QUIT")

index = 0

while index < len(samples):
    frame_id, slot_id, crop = samples[index]

    scale = min(4, 700 / max(crop.shape[0], crop.shape[1]))
    width = max(1, int(crop.shape[1] * scale))
    height = max(1, int(crop.shape[0] * scale))

    display = cv2.resize(crop, (width, height))

    cv2.putText(
        display,
        f"{frame_id} - {slot_id} ({index + 1}/{len(samples)})",
        (10, 25),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.6,
        (255, 255, 255),
        2
    )

    cv2.imshow("ParkView - Label Training Images", display)

    key = cv2.waitKey(0) & 0xFF

    if key == ord("f"):
        cv2.imwrite(str(FREE_DIR / f"{frame_id}_{slot_id}.jpg"), crop)
        print("Labelled FREE:", frame_id, slot_id)

    elif key == ord("b"):
        cv2.imwrite(str(BUSY_DIR / f"{frame_id}_{slot_id}.jpg"), crop)
        print("Labelled BUSY:", frame_id, slot_id)

    elif key == ord("s"):
        print("Skipped:", frame_id, slot_id)

    elif key == ord("q"):
        break

    else:
        continue

    index += 1

cv2.destroyAllWindows()

print("\nLabelling session finished.")
print("FREE images:", len(list(FREE_DIR.glob("*.jpg"))))
print("BUSY images:", len(list(BUSY_DIR.glob("*.jpg"))))
