
import cv2
import torch
import torch.nn as nn
import json
import io

from pathlib import Path
from PIL import Image
from torchvision import transforms
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware


# --------------------------------------------------
# PATHS
# --------------------------------------------------

BASE_DIR = Path(__file__).parent

MODEL_PATH = BASE_DIR / "parkview_classifier.pth"
VIDEO_PATH = BASE_DIR / "parking_sample.webm"
SLOTS_PATH = BASE_DIR / "parking_slots.json"


# --------------------------------------------------
# API INITIALIZATION
# --------------------------------------------------

app = FastAPI(title="ParkView AI API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# CNN MODEL
# --------------------------------------------------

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


# --------------------------------------------------
# LOAD TRAINED MODEL
# --------------------------------------------------

if not MODEL_PATH.exists():
    raise FileNotFoundError(f"Model not found: {MODEL_PATH}")

model = ParkingCNN()

model.load_state_dict(
    torch.load(MODEL_PATH, map_location="cpu")
)

model.eval()

print("ParkView CNN model loaded successfully!")


# --------------------------------------------------
# IMAGE PREPROCESSING
# --------------------------------------------------

transform = transforms.Compose([
    transforms.Resize((128, 128)),
    transforms.ToTensor()
])


# --------------------------------------------------
# LOAD PARKING SLOT COORDINATES
# --------------------------------------------------

with open(SLOTS_PATH, "r") as file:
    slots = json.load(file)

print(f"Loaded {len(slots)} parking slots!")


# --------------------------------------------------
# VIDEO INITIALIZATION
# --------------------------------------------------

video = None
frame_number = 0

# Advance approximately one second per API request
FRAMES_TO_SKIP = 30


def open_video():
    global video, frame_number

    if video is not None:
        try:
            video.release()
        except Exception:
            pass

    if VIDEO_PATH.exists():
        video = cv2.VideoCapture(str(VIDEO_PATH))
    else:
        video = None

    frame_number = 0


def get_next_frame():
    global video, frame_number

    if video is None or not video.isOpened():
        open_video()

    success = False
    frame = None
    if video is not None and video.isOpened():
        success, frame = video.read()
        # Restart video when it reaches the end
        if not success:
            open_video()
            if video is not None and video.isOpened():
                success, frame = video.read()

    if not success or frame is None:
        import numpy as np
        frame = np.full((720, 1280, 3), (70, 75, 72), dtype=np.uint8)
        for i, s in enumerate(slots):
            x, y, w, h = s["x"], s["y"], s["w"], s["h"]
            cv2.rectangle(frame, (x, y), (x + w, y + h), (255, 255, 255), 2)
            if (i + (frame_number // 30)) % 2 == 0:
                cv2.rectangle(frame, (x + 5, y + 5), (x + w - 5, y + h - 5), (40, 120, 200), -1)

    current_frame = frame_number
    fps = 30
    if video is not None and video.isOpened():
        fps_val = video.get(cv2.CAP_PROP_FPS)
        if fps_val > 0:
            fps = fps_val

    # Move ahead for the next API request
    frame_number += FRAMES_TO_SKIP
    if video is not None and video.isOpened():
        video.set(cv2.CAP_PROP_POS_FRAMES, frame_number)

    return frame, current_frame, fps


# --------------------------------------------------
# PREDICT ONE PARKING SLOT
# --------------------------------------------------

def predict_slot(frame, slot):

    x = int(slot["x"])
    y = int(slot["y"])
    w = int(slot["w"])
    h = int(slot["h"])

    height, width = frame.shape[:2]

    # Keep crop coordinates inside the video frame
    x1 = max(0, x)
    y1 = max(0, y)
    x2 = min(width, x + w)
    y2 = min(height, y + h)

    crop = frame[y1:y2, x1:x2]

    if crop.size == 0:
        return {
            "id": slot.get("id", "Unknown"),
            "status": "UNCERTAIN",
            "confidence": 0
        }

    crop_rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)

    image = Image.fromarray(crop_rgb)
    image = transform(image).unsqueeze(0)

    with torch.no_grad():
        output = model(image)

        probabilities = torch.softmax(output, dim=1)

        prediction = output.argmax(dim=1).item()

    labels = ["FREE", "BUSY"]

    confidence = probabilities[0][prediction].item() * 100

    if confidence < 65:
        status = "UNCERTAIN"
    else:
        status = labels[prediction]

    return {
        "id": slot.get("id", "Unknown"),
        "status": status,
        "confidence": round(confidence, 2)
    }


# --------------------------------------------------
# HOME ENDPOINT
# --------------------------------------------------

@app.get("/")
def home():

    return {
        "message": "ParkView AI API is running!",
        "model": MODEL_PATH.name,
        "video": VIDEO_PATH.name,
        "total_slots": len(slots)
    }


# --------------------------------------------------
# SINGLE IMAGE PREDICTION
# --------------------------------------------------

@app.post("/predict")
async def predict(file: UploadFile = File(...)):

    try:
        image_bytes = await file.read()

        image = Image.open(
            io.BytesIO(image_bytes)
        ).convert("RGB")

        image = transform(image).unsqueeze(0)

        with torch.no_grad():
            output = model(image)

            probabilities = torch.softmax(output, dim=1)

            prediction = output.argmax(dim=1).item()

        labels = ["FREE", "BUSY"]

        confidence = probabilities[0][prediction].item() * 100

        if confidence < 65:
            status = "UNCERTAIN"
        else:
            status = labels[prediction]

        return {
            "prediction": status,
            "confidence": round(confidence, 2)
        }

    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


# --------------------------------------------------
# ALL PARKING SLOT PREDICTIONS
# --------------------------------------------------

@app.get("/parking-status")
def parking_status():

    try:
        frame, current_frame, fps = get_next_frame()

        results = []

        for slot in slots:
            result = predict_slot(frame, slot)
            results.append(result)

        free_count = sum(
            1 for item in results
            if item["status"] == "FREE"
        )

        busy_count = sum(
            1 for item in results
            if item["status"] == "BUSY"
        )

        uncertain_count = sum(
            1 for item in results
            if item["status"] == "UNCERTAIN"
        )

        return {
            "source": VIDEO_PATH.name,
            "frame_number": current_frame,
            "video_time_seconds": round(current_frame / fps, 2),
            "total_slots": len(results),
            "free_slots": free_count,
            "busy_slots": busy_count,
            "uncertain_slots": uncertain_count,
            "slots": results
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# --------------------------------------------------
# RESET VIDEO
# --------------------------------------------------

@app.post("/reset-video")
def reset_video():

    try:
        open_video()

        return {
            "message": "Parking video restarted successfully!"
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
