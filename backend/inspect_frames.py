
import cv2
from pathlib import Path

BASE_DIR = Path(__file__).parent
FRAME_DIR = BASE_DIR / "training_frames"

images = sorted(FRAME_DIR.glob("*.jpg"))

if not images:
    print("No extracted frames found!")
    exit()

index = 0

print("PARKVIEW FRAME INSPECTOR")
print("RIGHT ARROW / D = Next frame")
print("LEFT ARROW / A = Previous frame")
print("Q = Quit")

while True:
    image = cv2.imread(str(images[index]))

    if image is None:
        print("Could not read:", images[index].name)
        break

    display = image.copy()

    cv2.putText(
        display,
        f"Frame {index + 1}/{len(images)} - {images[index].name}",
        (30, 50),
        cv2.FONT_HERSHEY_SIMPLEX,
        1,
        (0, 255, 0),
        2
    )

    cv2.imshow("ParkView - Inspect Training Frames", display)

    key = cv2.waitKey(0) & 0xFF

    if key == ord("q"):
        break

    elif key == ord("d") or key == 83:
        index = min(index + 1, len(images) - 1)

    elif key == ord("a") or key == 81:
        index = max(index - 1, 0)

cv2.destroyAllWindows()
