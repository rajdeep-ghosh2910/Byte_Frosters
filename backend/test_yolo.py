
from ultralytics import YOLO
import cv2
from pathlib import Path

model = YOLO("yolo26n.pt")
vehicle_classes = [2, 3, 5, 7]

video_path = Path(__file__).with_name("parking_sample.webm")
cap = cv2.VideoCapture(str(video_path))

if not cap.isOpened():
    print("Error: Could not open parking video.")
    exit()

while cap.isOpened():
    success, frame = cap.read()

    if not success:
        break

    results = model.track(
        frame,
        classes=vehicle_classes,
        conf=0.30,
        persist=True,
        tracker="bytetrack.yaml",
        verbose=False,
        imgsz=640
    )

    annotated_frame = results[0].plot()

    vehicle_count = len(results[0].boxes) if results[0].boxes is not None else 0

    cv2.putText(
        annotated_frame,
        f"Vehicles detected: {vehicle_count}",
        (20, 40),
        cv2.FONT_HERSHEY_SIMPLEX,
        1,
        (0, 255, 0),
        2
    )

    cv2.imshow("ParkView - Parking CCTV", annotated_frame)

    key = cv2.waitKey(1) & 0xFF

    if key == ord("q"):
        break

    elif key == ord(" "):
        while True:
            key = cv2.waitKey(0) & 0xFF

            if key == ord(" "):
                break

            elif key == ord("q"):
                cap.release()
                cv2.destroyAllWindows()
                exit()

cap.release()
cv2.destroyAllWindows()
