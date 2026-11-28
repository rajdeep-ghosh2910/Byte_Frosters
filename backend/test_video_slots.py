
import cv2
import torch
import torch.nn as nn
import json
from pathlib import Path
from torchvision import transforms
from PIL import Image

# Paths
BASE_DIR = Path(__file__).parent
VIDEO_PATH = BASE_DIR / "parking_sample.webm"
MODEL_PATH = BASE_DIR / "parkview_classifier.pth"
SLOTS_PATH = BASE_DIR / "parking_slots.json"


# CNN architecture (must match training architecture)
class ParkingCNN(nn.Module):
    def __init__(self):
        super().__init__()

        self.features = nn.Sequential(
            nn.Conv2d(3, 16, 3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),

            nn.Conv2d(16, 32, 3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),

            nn.Conv2d(32, 64, 3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),

            nn.AdaptiveAvgPool2d((1, 1))
        )

        self.classifier = nn.Linear(64, 2)

    def forward(self, x):
        x = self.features(x)
        x = x.flatten(1)
        return self.classifier(x)


# Load the new ParkView model
model = ParkingCNN()
model.load_state_dict(
    torch.load(MODEL_PATH, map_location="cpu")
)
model.eval()

transform = transforms.Compose([
    transforms.Resize((128, 128)),
    transforms.ToTensor()
])

# Load parking slots
with open(SLOTS_PATH, "r") as file:
    slots = json.load(file)

# Open video
cap = cv2.VideoCapture(str(VIDEO_PATH))

if not cap.isOpened():
    print("Cannot open video")
    exit()

print("ParkView NEW model testing started")
print("Model:", MODEL_PATH.name)
print("Press Q to quit, SPACE to pause")

paused = False
frame = None

while True:

    if not paused:
        success, frame = cap.read()

        if not success:
            print("Video ended")
            break

    display = frame.copy()

    for slot in slots:
        x = slot["x"]
        y = slot["y"]
        w = slot["w"]
        h = slot["h"]

        crop = frame[y:y+h, x:x+w]

        if crop.size == 0:
            continue

        crop_rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
        pil_image = Image.fromarray(crop_rgb)
        input_tensor = transform(pil_image).unsqueeze(0)

        with torch.no_grad():
            output = model(input_tensor)
            probabilities = torch.softmax(output, dim=1)
            prediction = output.argmax(dim=1).item()

        confidence = probabilities[0][prediction].item() * 100

        if confidence < 65:
            status = "UNCERTAIN"
            color = (0, 255, 255)
        elif prediction == 0:
            status = "FREE"
            color = (0, 255, 0)
        else:
            status = "BUSY"
            color = (0, 0, 255)

        cv2.rectangle(
            display,
            (x, y),
            (x + w, y + h),
            color,
            2
        )

        cv2.putText(
            display,
            f'{slot["id"]}: {status} {confidence:.0f}%',
            (x, max(y - 7, 20)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            color,
            2
        )

    cv2.imshow("ParkView - NEW Model Test", display)

    key = cv2.waitKey(1) & 0xFF

    if key == ord("q"):
        break

    elif key == ord(" "):
        paused = not paused

cap.release()
cv2.destroyAllWindows()
