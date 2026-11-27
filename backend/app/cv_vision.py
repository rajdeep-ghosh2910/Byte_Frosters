from __future__ import annotations

import random
from typing import Any, Dict, List, Optional

import cv2
import numpy as np

from .cv_auth import decode_base64_image, encode_image_b64


def generate_synthetic_lot_frame(
    rows: int = 2,
    cols: int = 4,
    occupied_indices: Optional[set[int]] = None,
) -> np.ndarray:
    """
    Create a synthetic top-down parking lot camera frame (640x360) with bay markings
    and vehicles in occupied bays so OpenCV edge/contour detection can analyze it.
    """
    width, height = 640, 360
    frame = np.full((height, width, 3), (38, 43, 52), dtype=np.uint8)
    # Asphalt noise texture
    noise = np.random.default_rng(42).integers(-8, 9, size=frame.shape, dtype=np.int16)
    frame = np.clip(frame.astype(np.int16) + noise, 0, 255).astype(np.uint8)

    margin_x, margin_y = 48, 50
    usable_w = width - margin_x * 2
    usable_h = height - margin_y * 2
    cell_w = usable_w // cols
    cell_h = usable_h // rows

    if occupied_indices is None:
        occupied_indices = {
            idx for idx in range(rows * cols) if random.random() < 0.45
        }

    for r in range(rows):
        for c in range(cols):
            idx = r * cols + c
            x1 = margin_x + c * cell_w + 6
            y1 = margin_y + r * cell_h + 10
            x2 = margin_x + (c + 1) * cell_w - 6
            y2 = margin_y + (r + 1) * cell_h - 10
            # White bay lines
            cv2.rectangle(frame, (x1, y1), (x2, y2), (210, 215, 220), 2)

            if idx in occupied_indices:
                # Draw a stylized car body + windshield + roof so Canny/variance spikes
                pad_x = max(8, (x2 - x1) // 6)
                pad_y = max(8, (y2 - y1) // 6)
                car_color = random.choice(
                    [(65, 95, 195), (200, 205, 212), (45, 130, 110), (185, 85, 65)]
                )
                cv2.rectangle(
                    frame,
                    (x1 + pad_x, y1 + pad_y),
                    (x2 - pad_x, y2 - pad_y),
                    car_color,
                    -1,
                )
                cv2.rectangle(
                    frame,
                    (x1 + pad_x + 4, y1 + pad_y + 8),
                    (x2 - pad_x - 4, y2 - pad_y - 10),
                    (25, 30, 38),
                    -1,
                )
                cv2.rectangle(
                    frame,
                    (x1 + pad_x, y1 + pad_y),
                    (x2 - pad_x, y2 - pad_y),
                    (240, 240, 240),
                    1,
                )

    return frame


def analyze_parking_frame(
    image_b64: Optional[str],
    rows: int = 2,
    cols: int = 4,
    slot_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Use OpenCV (GaussianBlur + Canny edges + contour/intensity variance per bay ROI)
    to classify each bay as 'free' or 'occupied' and return HUD boxes + annotated JPEG.
    """
    if image_b64:
        frame = decode_base64_image(image_b64)
        frame = cv2.resize(frame, (640, 360), interpolation=cv2.INTER_AREA)
        source = "uploaded_camera_frame"
    else:
        frame = generate_synthetic_lot_frame(rows=rows, cols=cols)
        source = "opencv_rtsp_simulator"

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 50, 140)

    height, width = frame.shape[:2]
    margin_x, margin_y = 48, 50
    usable_w = width - margin_x * 2
    usable_h = height - margin_y * 2
    cell_w = usable_w / cols
    cell_h = usable_h / rows

    annotated = frame.copy()
    detections: List[Dict[str, Any]] = []
    occupied_count = 0

    for r in range(rows):
        row_letter = chr(65 + r)
        for c in range(cols):
            idx = r * cols + c
            slot_id = (
                slot_ids[idx]
                if slot_ids and idx < len(slot_ids)
                else f"{row_letter}{c + 1:02d}"
            )
            x1 = int(margin_x + c * cell_w + 8)
            y1 = int(margin_y + r * cell_h + 12)
            x2 = int(margin_x + (c + 1) * cell_w - 8)
            y2 = int(margin_y + (r + 1) * cell_h - 12)

            roi_edges = edges[y1:y2, x1:x2]
            roi_gray = gray[y1:y2, x1:x2]
            edge_density = float(np.count_nonzero(roi_edges)) / max(1, roi_edges.size)
            intensity_std = float(np.std(roi_gray))

            # Occupied bays have strong edges + higher variance from vehicle body/windows
            score = edge_density * 2.4 + (intensity_std / 120.0)
            is_occupied = edge_density > 0.045 or intensity_std > 24.0
            confidence = min(0.99, max(0.62, 0.65 + abs(score - 0.22)))

            if is_occupied:
                occupied_count += 1
                color = (68, 68, 239)  # BGR rose/red
                status = "occupied"
                hud_label = f"{slot_id} • CAR {int(confidence * 100)}%"
            else:
                color = (129, 185, 16)  # BGR emerald
                status = "free"
                hud_label = f"{slot_id} • OPEN"

            cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)
            cv2.putText(
                annotated,
                slot_id if not is_occupied else f"{slot_id} CAR",
                (x1 + 4, y1 + 18),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.45,
                color,
                1,
                cv2.LINE_AA,
            )

            detections.append(
                {
                    "id": slot_id,
                    "label": hud_label,
                    "x": round((x1 / width) * 100, 2),
                    "y": round((y1 / height) * 100, 2),
                    "w": round(((x2 - x1) / width) * 100, 2),
                    "h": round(((y2 - y1) / height) * 100, 2),
                    "status": status,
                    "confidence": round(confidence, 3),
                    "edge_density": round(edge_density, 4),
                    "intensity_std": round(intensity_std, 2),
                }
            )

    return {
        "source": source,
        "total_bays": len(detections),
        "occupied_bays": occupied_count,
        "available_bays": len(detections) - occupied_count,
        "boxes": detections,
        "annotated_frame_b64": encode_image_b64(annotated),
    }
