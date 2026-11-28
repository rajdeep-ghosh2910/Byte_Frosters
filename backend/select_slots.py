
import cv2
import json
from pathlib import Path

video_path = Path(__file__).with_name("parking_sample.webm")
cap = cv2.VideoCapture(str(video_path))

if not cap.isOpened():
    print("Cannot open video")
    exit()

window = "ParkView - Select Slots"

paused = False
frame = None
slots = []
drawing = False
start_x, start_y = 0, 0
current_x, current_y = 0, 0


def mouse_callback(event, x, y, flags, param):
    global drawing, start_x, start_y, current_x, current_y, slots

    if not paused:
        return

    if event == cv2.EVENT_LBUTTONDOWN:
        drawing = True
        start_x, start_y = x, y
        current_x, current_y = x, y

    elif event == cv2.EVENT_MOUSEMOVE and drawing:
        current_x, current_y = x, y

    elif event == cv2.EVENT_LBUTTONUP and drawing:
        drawing = False
        current_x, current_y = x, y

        left = min(start_x, x)
        top = min(start_y, y)
        width = abs(x - start_x)
        height = abs(y - start_y)

        if width > 10 and height > 10:
            slots.append({
                "id": f"A{len(slots) + 1}",
                "x": left,
                "y": top,
                "w": width,
                "h": height
            })
            print(f"Selected A{len(slots)}")


cv2.namedWindow(window)
cv2.setMouseCallback(window, mouse_callback)

print("SPACE = Pause/Resume")
print("Mouse drag = Draw rectangle")
print("U = Undo last rectangle")
print("S = Save slots")
print("Q = Quit")

while True:

    if not paused:
        success, frame = cap.read()
        if not success:
            break

    display = frame.copy()

    for slot in slots:
        x, y, w, h = slot["x"], slot["y"], slot["w"], slot["h"]
        cv2.rectangle(display, (x, y), (x + w, y + h), (0, 255, 0), 2)
        cv2.putText(display, slot["id"], (x, y - 5),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2)

    if drawing:
        cv2.rectangle(
            display,
            (start_x, start_y),
            (current_x, current_y),
            (255, 0, 0),
            2
        )

    cv2.imshow(window, display)

    key = cv2.waitKey(30) & 0xFF

    if key == ord(" "):
        paused = not paused
        print("Paused" if paused else "Playing")

    elif key == ord("u"):
        if slots:
            removed = slots.pop()
            print("Removed", removed["id"])

    elif key == ord("s"):
        save_path = Path(__file__).with_name("parking_slots.json")
        with open(save_path, "w") as f:
            json.dump(slots, f, indent=4)
        print("Slots saved:", len(slots))

    elif key == ord("q"):
        break

cap.release()
cv2.destroyAllWindows()
