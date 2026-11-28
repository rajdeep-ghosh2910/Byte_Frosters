
import cv2
import random
from pathlib import Path

BASE_DIR = Path(__file__).parent / "training_data"

free_images = list((BASE_DIR / "free").glob("*.jpg"))
busy_images = list((BASE_DIR / "busy").glob("*.jpg"))

# Select 15 random images from each category
random.seed(42)
samples = (
    [(path, "FREE") for path in random.sample(free_images, min(15, len(free_images)))]
    + [(path, "BUSY") for path in random.sample(busy_images, min(15, len(busy_images)))]
)

random.shuffle(samples)

index = 0

print("TRAINING DATA INSPECTOR")
print("RIGHT ARROW / D = Next image")
print("LEFT ARROW / A = Previous image")
print("Q = Quit")

while 0 <= index < len(samples):
    path, label = samples[index]

    image = cv2.imread(str(path))

    if image is None:
        print("Could not read:", path)
        index += 1
        continue

    display = image.copy()
    cv2.putText(
        display,
        f"{label} | {path.name} | {index + 1}/{len(samples)}",
        (5, 20),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.45,
        (0, 255, 255),
        1
    )

    cv2.imshow("Training Data Inspection", display)

    key = cv2.waitKey(0) & 0xFF

    if key in (ord("q"), ord("Q")):
        break
    elif key in (ord("d"), ord("D"), 83):
        index += 1
    elif key in (ord("a"), ord("A"), 81):
        index -= 1

cv2.destroyAllWindows()
