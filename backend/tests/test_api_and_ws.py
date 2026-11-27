from __future__ import annotations

import base64
import time

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.cv_auth import generate_demo_face_image
from app.main import app
from app.state import state_manager


@pytest.fixture()
def client() -> TestClient:
    with TestClient(app) as c:
        yield c


def _blank_image_b64() -> str:
    img = np.full((200, 200, 3), (240, 240, 240), dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def test_health(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"


def test_login_and_me(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/auth/login",
        json={
            "role": "driver",
            "identifier": "+91 98300 41290",
            "secret": "482910",
            "use_otp": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["user"]["role"] == "driver"
    token = data["access_token"]

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["user"]["identifier"] == "+91 98300 41290"


def test_opencv_face_auth_verify_and_reject_blank(client: TestClient) -> None:
    face_b64 = generate_demo_face_image("test-driver-1")
    check = client.post("/api/v1/auth/face-check", json={"face_image_b64": face_b64})
    assert check.status_code == 200
    assert check.json()["face_detected"] is True
    assert check.json()["liveness_passed"] is True
    assert check.json()["annotated_preview_b64"].startswith("data:image/jpeg;base64,")

    verify_ok = client.post(
        "/api/v1/auth/face-verify",
        json={
            "role": "driver",
            "identifier": "face.driver@kolkata.in",
            "full_name": "Face Driver",
            "face_image_b64": face_b64,
        },
    )
    assert verify_ok.status_code == 200
    assert verify_ok.json()["cv_verification"]["face_detected"] is True
    assert verify_ok.json()["user"]["face_enrolled"] is True

    verify_fail = client.post(
        "/api/v1/auth/face-verify",
        json={
            "role": "driver",
            "identifier": "face.driver@kolkata.in",
            "face_image_b64": _blank_image_b64(),
        },
    )
    assert verify_fail.status_code == 401


def test_temporary_slot_locks_conflict_release_and_websocket(client: TestClient) -> None:
    token_a = client.post(
        "/api/v1/auth/login",
        json={"role": "driver", "identifier": "driverA@test.in", "secret": "482910", "use_otp": True},
    ).json()["access_token"]
    token_b = client.post(
        "/api/v1/auth/login",
        json={"role": "driver", "identifier": "driverB@test.in", "secret": "482910", "use_otp": True},
    ).json()["access_token"]

    # Find an available slot in quest-mall quest-b1
    locs = client.get("/api/v1/locations").json()["locations"]
    quest = next(l for l in locs if l["id"] == "quest-mall")
    zone = quest["zones"][0]
    avail_slot = next(s for s in zone["slots"] if s["status"] == "available")

    with client.websocket_connect("/ws/slots") as ws:
        snap = ws.receive_json()
        assert snap["event"] == "snapshot"

        # Driver A acquires temporary checkout lock
        lock_resp = client.post(
            "/api/v1/locks",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "location_id": "quest-mall",
                "zone_id": zone["id"],
                "slot_id": avail_slot["id"],
                "ttl_seconds": 60,
            },
        )
        assert lock_resp.status_code == 200
        lock_rec = lock_resp.json()["lock"]
        assert lock_rec["slotId"] == avail_slot["id"]

        ws_locked = ws.receive_json()
        assert ws_locked["event"] == "slot_locked"
        assert ws_locked["data"]["slotId"] == avail_slot["id"]

        # Driver B cannot lock the same slot -> 409 Conflict
        conflict = client.post(
            "/api/v1/locks",
            headers={"Authorization": f"Bearer {token_b}"},
            json={
                "location_id": "quest-mall",
                "zone_id": zone["id"],
                "slot_id": avail_slot["id"],
                "ttl_seconds": 60,
            },
        )
        assert conflict.status_code == 409

        # Release temporary lock
        rel = client.delete(
            f"/api/v1/locks/{lock_rec['lockId']}",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert rel.status_code == 200
        assert rel.json()["released"] is True

        ws_unlocked = ws.receive_json()
        assert ws_unlocked["event"] == "slot_unlocked"
        assert ws_unlocked["data"]["slotId"] == avail_slot["id"]


def test_booking_lifecycle_and_lock_expiry(client: TestClient) -> None:
    token = client.post(
        "/api/v1/auth/login",
        json={"role": "driver", "identifier": "booker@test.in", "secret": "482910", "use_otp": True},
    ).json()["access_token"]

    locs = client.get("/api/v1/locations").json()["locations"]
    quest = next(l for l in locs if l["id"] == "quest-mall")
    zone = quest["zones"][0]
    avail_slot = next(s for s in zone["slots"] if s["status"] == "available")

    booking_resp = client.post(
        "/api/v1/bookings",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "location_id": "quest-mall",
            "zone_id": zone["id"],
            "slot_id": avail_slot["id"],
            "payment_method": "upi",
            "hold_speed_multiplier": 30,
        },
    )
    assert booking_resp.status_code == 200
    booking = booking_resp.json()["booking"]
    assert booking["phase"] == "holding"

    arrive_resp = client.post(
        f"/api/v1/bookings/{booking['id']}/arrive",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert arrive_resp.status_code == 200
    assert arrive_resp.json()["booking"]["phase"] == "active"

    exit_resp = client.post(
        f"/api/v1/bookings/{booking['id']}/exit?extra_demo_minutes=90",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert exit_resp.status_code == 200
    assert exit_resp.json()["booking"]["phase"] == "completed"
    assert exit_resp.json()["booking"]["finalExtraCharged"] > 0

    # Test forced expiry via timestamp manipulation + reaper
    lock_resp = client.post(
        "/api/v1/locks",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "location_id": "quest-mall",
            "zone_id": zone["id"],
            "slot_id": avail_slot["id"],
            "ttl_seconds": 30,
        },
    )
    assert lock_resp.status_code == 200
    key = ("quest-mall", zone["id"], avail_slot["id"])
    state_manager.slot_locks[key]["expiresAt"] = int(time.time() * 1000) - 1000
    # Wait ~1.2s for background reaper or verify slot becomes free
    time.sleep(1.3)
    assert key not in state_manager.slot_locks


def test_opencv_vision_detect_slots(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/vision/detect-slots",
        json={"rows": 2, "cols": 4, "apply_to_zone": False},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_bays"] == 8
    assert len(data["boxes"]) == 8
    assert data["annotated_frame_b64"].startswith("data:image/jpeg;base64,")
