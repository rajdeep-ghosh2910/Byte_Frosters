
import cv2
import json
from pathlib import Path

BASE_DIR = Path(__file__).parent

with open(BASE_DIR / "parking_slots.json") as f:
    slots = json.load(f)

cap = cv2.VideoCapture(str(BASE_DIR / "parking_sample.webm"))

# Read one frame
success, frame = cap.read()

if not success:
    print("Could not read video")
    exit()

# Select first parking slot
slot = slots[0]

x, y, w, h = slot["x"], slot["y"], slot["w"], slot["h"]

padding = 30

x1 = max(0, x - padding)
y1 = max(0, y - padding)
x2 = min(frame.shape[1], x + w + padding)
y2 = min(frame.shape[0], y + h + padding)

crop = frame[y1:y2, x1:x2]

cv2.imshow("Original parking slot", crop)
cv2.waitKey(0)

cv2.imwrite(str(BASE_DIR / "sample_slot.jpg"), crop)

cap.release()
cv2.destroyAllWindows()

print("Saved sample_slot.jpg")