from __future__ import annotations

import base64
import socket
from typing import Any, Optional

import cv2
import numpy as np

try:
    import qrcode
except ImportError:  # pragma: no cover - graceful fallback if pip install not yet run
    qrcode = None  # type: ignore[assignment]


def generate_qr_png_bytes(payload: str, box_size: int = 8) -> bytes:
    """Generate a crisp scannable PNG QR code for booking & gate entry verification."""
    if qrcode is None:
        # Fallback stamped pass PNG so backend boots cleanly even before pip install qrcode
        canvas = np.full((240, 240, 3), 255, dtype=np.uint8)
        cv2.rectangle(canvas, (10, 10), (230, 230), (6, 95, 70), 3)
        cv2.putText(canvas, "PARKVIEW PASS", (26, 95), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (6, 95, 70), 2)
        cv2.putText(canvas, payload[:18], (22, 135), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (15, 23, 42), 1)
        ok, buf = cv2.imencode(".png", canvas)
        return buf.tobytes() if ok else b""

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=1,
        border=3,
    )
    qr.add_data(payload)
    qr.make(fit=True)
    mat = np.array(qr.get_matrix(), dtype=np.uint8)
    gray = np.where(mat, 0, 255).astype(np.uint8)
    scale = max(4, min(box_size, 12))
    scaled = cv2.resize(
        gray,
        (mat.shape[1] * scale, mat.shape[0] * scale),
        interpolation=cv2.INTER_NEAREST,
    )
    bgr = cv2.cvtColor(scaled, cv2.COLOR_GRAY2BGR)
    ok, buf = cv2.imencode(".png", bgr)
    if not ok:
        raise ValueError("Failed to encode QR PNG")
    return buf.tobytes()


def _detect_lan_ip() -> str:
    """Detect active LAN IPv4 so phone cameras on Wi-Fi can open scanned QR links."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        if ip and not ip.startswith("127."):
            return ip
    except Exception:
        pass
    finally:
        s.close()
    return "127.0.0.1"


def resolve_public_base_url(request: Any = None) -> str:
    """Resolve an HTTP base URL usable by phone cameras scanning the QR code."""
    if request is not None:
        raw_host = (
            request.headers.get("x-forwarded-host")
            or request.headers.get("host")
            or ""
        ).strip()
        scheme = request.headers.get("x-forwarded-proto") or request.url.scheme or "http"
        host_only = raw_host.split(":", 1)[0].lower()
        if raw_host and host_only not in ("localhost", "127.0.0.1", "0.0.0.0", "testserver"):
            # If Vite dev port :5173 was forwarded, point phone QR to unified port :8000
            if raw_host.endswith(":5173"):
                return f"{scheme}://{host_only}:8000"
            return f"{scheme}://{raw_host}"
    return f"http://{_detect_lan_ip()}:8000"


def build_pass_url(booking_id: str, request: Any = None) -> str:
    return f"{resolve_public_base_url(request)}/pass/{booking_id}"


def generate_qr_data_url(payload: str, box_size: int = 8) -> str:
    raw = generate_qr_png_bytes(payload, box_size=box_size)
    return "data:image/png;base64," + base64.b64encode(raw).decode("ascii")


def decode_qr_image_b64(image_b64: str) -> Optional[str]:
    """Decode a QR code from a base64 / data-URL image using QRCodeDetector."""
    payload = image_b64.strip()
    if "," in payload and payload.startswith("data:image"):
        payload = payload.split(",", 1)[1]
    raw = base64.b64decode(payload)
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return None

    detectors = []
    if hasattr(cv2, "QRCodeDetectorAruco"):
        detectors.append(cv2.QRCodeDetectorAruco())
    detectors.append(cv2.QRCodeDetector())

    padded = cv2.copyMakeBorder(
        img, 30, 30, 30, 30, cv2.BORDER_CONSTANT, value=[255, 255, 255]
    )
    gray = cv2.cvtColor(padded, cv2.COLOR_BGR2GRAY)
    candidates = (
        padded,
        gray,
        cv2.resize(padded, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_NEAREST),
        cv2.resize(padded, None, fx=1.5, fy=1.5, interpolation=cv2.INTER_CUBIC),
        img,
    )
    for det in detectors:
        for candidate in candidates:
            try:
                decoded, _, _ = det.detectAndDecode(candidate)
                if decoded and decoded.strip():
                    return decoded.strip()
            except Exception:
                pass
    return None
