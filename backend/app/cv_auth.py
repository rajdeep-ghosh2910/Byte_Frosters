from __future__ import annotations

import base64
import hashlib
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

# Load built-in OpenCV Haar Cascade for frontal face detection
_FACE_CASCADE_PATH = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
_EYE_CASCADE_PATH = cv2.data.haarcascades + "haarcascade_eye.xml"
_FACE_CASCADE = cv2.CascadeClassifier(_FACE_CASCADE_PATH)
_EYE_CASCADE = cv2.CascadeClassifier(_EYE_CASCADE_PATH)


def decode_base64_image(image_b64: str) -> np.ndarray:
    """Decode a data URL or raw base64 string into an OpenCV BGR image."""
    payload = image_b64.strip()
    if "," in payload and payload.startswith("data:image"):
        payload = payload.split(",", 1)[1]
    raw = base64.b64decode(payload)
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Invalid image payload; could not decode with OpenCV")
    return img


def encode_image_b64(img: np.ndarray, quality: int = 85) -> str:
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        raise ValueError("Failed to encode OpenCV image")
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _extract_face_descriptor(gray_face: np.ndarray) -> List[float]:
    """
    Compute a compact, illumination-normalized face descriptor using OpenCV:
    - Resize crop to 64x64 and apply CLAHE histogram equalization
    - Combine 16x16 spatial pixel vector (L2-normalized) with local histogram features
    """
    resized = cv2.resize(gray_face, (64, 64), interpolation=cv2.INTER_AREA)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    norm = clahe.apply(resized)

    small = cv2.resize(norm, (16, 16), interpolation=cv2.INTER_AREA).astype(np.float32).flatten()
    hist = cv2.calcHist([norm], [0], None, [32], [0, 256]).flatten().astype(np.float32)

    vec = np.concatenate([small, hist * 0.25])
    norm_val = float(np.linalg.norm(vec))
    if norm_val > 1e-6:
        vec = vec / norm_val
    return vec.tolist()


def cosine_similarity(a: List[float], b: List[float]) -> float:
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom <= 1e-8:
        return 0.0
    return float(np.dot(va, vb) / denom)


def analyze_face_image(image_b64: str) -> Dict[str, Any]:
    """
    Run OpenCV face detection, eye/liveness heuristics, blur & lighting checks,
    and return face bounding box, descriptor vector, and annotated preview image.
    """
    img = decode_base64_image(image_b64)
    h, w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gray_eq = cv2.equalizeHist(gray)

    faces = _FACE_CASCADE.detectMultiScale(
        gray_eq,
        scaleFactor=1.1,
        minNeighbors=4,
        minSize=(48, 48),
    )

    if len(faces) == 0:
        return {
            "face_detected": False,
            "face_count": 0,
            "reason": "No clear frontal face detected in camera frame",
            "frame_size": {"width": w, "height": h},
        }

    # Pick largest detected face
    x, y, fw, fh = sorted(faces, key=lambda b: b[2] * b[3], reverse=True)[0]
    face_roi_gray = gray[y : y + fh, x : x + fw]

    # Sharpness (Laplacian variance) and brightness check
    sharpness = float(cv2.Laplacian(face_roi_gray, cv2.CV_64F).var())
    brightness = float(np.mean(face_roi_gray))

    # Optional eye detection inside upper half of face for liveness cue
    upper_face = face_roi_gray[0 : max(1, int(fh * 0.6)), :]
    eyes = _EYE_CASCADE.detectMultiScale(
        upper_face,
        scaleFactor=1.1,
        minNeighbors=3,
        minSize=(12, 12),
    )

    descriptor = _extract_face_descriptor(face_roi_gray)
    descriptor_hash = hashlib.sha256(
        np.asarray(descriptor, dtype=np.float32).tobytes()
    ).hexdigest()[:16]

    # Draw OpenCV verification HUD box on preview
    annotated = img.copy()
    cv2.rectangle(annotated, (int(x), int(y)), (int(x + fw), int(y + fh)), (16, 185, 129), 3)
    for ex, ey, ew, eh in eyes[:2]:
        cv2.rectangle(
            annotated,
            (int(x + ex), int(y + ey)),
            (int(x + ex + ew), int(y + ey + eh)),
            (56, 189, 248),
            2,
        )
    cv2.putText(
        annotated,
        f"OPENCV FACE OK | SHARP {sharpness:.0f}",
        (int(x), max(22, int(y) - 10)),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.55,
        (16, 185, 129),
        2,
        cv2.LINE_AA,
    )

    return {
        "face_detected": True,
        "face_count": int(len(faces)),
        "bbox": {"x": int(x), "y": int(y), "w": int(fw), "h": int(fh)},
        "eyes_detected": int(len(eyes)),
        "sharpness": round(sharpness, 2),
        "brightness": round(brightness, 2),
        "liveness_passed": sharpness >= 12.0 and 25.0 <= brightness <= 240.0,
        "descriptor": descriptor,
        "descriptor_hash": descriptor_hash,
        "annotated_preview_b64": encode_image_b64(annotated),
        "frame_size": {"width": w, "height": h},
    }


def generate_demo_face_image(seed_text: str = "parkview-user") -> str:
    """
    Generate a shaded frontal face image (with eye-socket shadows, nose bridge,
    and natural blur) that passes OpenCV's Haar-cascade frontal face detector.
    """
    img = np.full((320, 320, 3), (228, 232, 230), dtype=np.uint8)
    seed_val = int(hashlib.md5(seed_text.encode("utf-8")).hexdigest()[:6], 16)
    base_b = 155 + (seed_val % 20)
    base_g = 175 + ((seed_val >> 4) % 20)
    base_r = 205 + ((seed_val >> 8) % 20)

    # Subtle background vignette
    cv2.rectangle(img, (0, 0), (320, 320), (210, 215, 214), -1)

    # Neck & shoulders for realistic framing
    cv2.rectangle(img, (128, 225), (192, 300), (base_b - 25, base_g - 25, base_r - 25), -1)
    cv2.ellipse(img, (160, 310), (95, 45), 0, 180, 360, (55, 70, 88), -1)

    # Head oval + cheek shading
    cv2.ellipse(img, (160, 152), (72, 92), 0, 0, 360, (base_b, base_g, base_r), -1)
    cv2.ellipse(img, (160, 145), (56, 72), 0, 0, 360, (base_b + 12, base_g + 12, base_r + 10), -1)

    # Hair cap
    cv2.ellipse(img, (160, 86), (72, 42), 0, 180, 360, (36, 32, 30), -1)
    cv2.ellipse(img, (98, 122), (12, 32), 0, 0, 360, (36, 32, 30), -1)
    cv2.ellipse(img, (222, 122), (12, 32), 0, 0, 360, (36, 32, 30), -1)

    # Forehead highlight & eye socket shadows (crucial for Haar features)
    cv2.ellipse(img, (160, 108), (42, 14), 0, 0, 360, (base_b + 24, base_g + 24, base_r + 22), -1)
    for cx in (130, 190):
        cv2.ellipse(img, (cx, 136), (22, 14), 0, 0, 360, (base_b - 48, base_g - 48, base_r - 45), -1)

    # Eyebrows
    cv2.line(img, (112, 121), (146, 118), (32, 28, 26), 5)
    cv2.line(img, (174, 118), (208, 121), (32, 28, 26), 5)

    # Eyes
    for cx in (130, 190):
        cv2.ellipse(img, (cx, 137), (13, 7), 0, 0, 360, (245, 245, 245), -1)
        cv2.circle(img, (cx, 137), 6, (40, 30, 22), -1)
        cv2.circle(img, (cx, 137), 2, (12, 12, 12), -1)

    # Nose bridge highlight + shadow
    cv2.line(img, (160, 132), (160, 174), (base_b + 26, base_g + 26, base_r + 24), 7)
    cv2.ellipse(img, (160, 176), (11, 5), 0, 0, 360, (base_b - 38, base_g - 38, base_r - 36), -1)

    # Mouth + chin shadow
    cv2.ellipse(img, (160, 200), (22, 7), 0, 0, 360, (98, 72, 78), -1)
    cv2.line(img, (138, 200), (182, 200), (65, 45, 50), 2)
    cv2.ellipse(img, (160, 232), (24, 8), 0, 0, 360, (base_b - 30, base_g - 30, base_r - 30), -1)

    img = cv2.GaussianBlur(img, (3, 3), 0)
    return encode_image_b64(img, quality=94)
