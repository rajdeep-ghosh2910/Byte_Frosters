from __future__ import annotations

import asyncio
import base64
import time

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.cv_auth import generate_demo_face_image
from app.main import app


@pytest.fixture()
def client() -> TestClient:
    with TestClient(app) as c:
        yield c


def _blank_image_b64() -> str:
    img = np.full((200, 200, 3), (240, 240, 240), dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _auth_token(client: TestClient, role: str, identifier: str) -> str:
    resp = client.post(
        "/api/v1/auth/login",
        json={"role": role, "identifier": identifier, "secret": "482910", "use_otp": True},
    )
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_health_and_redis_availability(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["db_backend"] in ("sqlite", "postgresql")
    assert body["redis_backend"] in ("redis", "fakeredis")

    avail = client.get("/api/v1/availability?location_id=quest-mall")
    assert avail.status_code == 200
    items = avail.json()["availability"]
    assert len(items) == 1
    assert items[0]["locationId"] == "quest-mall"
    assert items[0]["availableSpots"] > 0


def test_login_and_me(client: TestClient) -> None:
    token = _auth_token(client, "driver", "+91 98300 41290")
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["user"]["identifier"] == "+91 98300 41290"


def test_opencv_face_auth_verify_and_reject_blank(client: TestClient) -> None:
    face_b64 = generate_demo_face_image("test-driver-1")
    check = client.post("/api/v1/auth/face-check", json={"face_image_b64": face_b64})
    assert check.status_code == 200
    assert check.json()["face_detected"] is True
    assert check.json()["liveness_passed"] is True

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


def test_slot_validation_locks_redis_availability_and_websocket(client: TestClient) -> None:
    token_a = _auth_token(client, "driver", "driverA@test.in")
    token_b = _auth_token(client, "driver", "driverB@test.in")
    mall_token = _auth_token(client, "mall", "ops@questmall.in")

    locs = client.get("/api/v1/locations").json()["locations"]
    quest = next(l for l in locs if l["id"] == "quest-mall")
    zone = quest["zones"][0]
    avail_slot = next(s for s in zone["slots"] if s["status"] == "available")
    blocked_slot = next(s for s in zone["slots"] if s["status"] == "blocked")

    initial_avail = client.get("/api/v1/availability?location_id=quest-mall").json()["availability"][0]["availableSpots"]

    # Slot validation: blocked slot cannot be locked -> 409
    blocked_resp = client.post(
        "/api/v1/locks",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"location_id": "quest-mall", "zone_id": zone["id"], "slot_id": blocked_slot["id"]},
    )
    assert blocked_resp.status_code == 409

    # Visibility validation: mall role cannot lock a drivers_only govt zone -> 403
    govt = next(l for l in locs if l["id"] == "park-street-govt")
    govt_avail = next(s for s in govt["zones"][0]["slots"] if s["status"] == "available")
    forbidden = client.post(
        "/api/v1/locks",
        headers={"Authorization": f"Bearer {mall_token}"},
        json={
            "location_id": govt["id"],
            "zone_id": govt["zones"][0]["id"],
            "slot_id": govt_avail["id"],
        },
    )
    assert forbidden.status_code == 403

    with client.websocket_connect("/ws/slots") as ws:
        snap = ws.receive_json()
        assert snap["event"] == "snapshot"

        # Driver A acquires temporary lock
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

        ws_locked = ws.receive_json()
        assert ws_locked["event"] == "slot_locked"
        assert ws_locked["data"]["slotId"] == avail_slot["id"]

        # Redis live availability decremented by 1
        after_lock_avail = client.get("/api/v1/availability?location_id=quest-mall").json()["availability"][0]["availableSpots"]
        assert after_lock_avail == initial_avail - 1

        # Driver B cannot lock same slot -> 409 Conflict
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

        after_unlock_avail = client.get("/api/v1/availability?location_id=quest-mall").json()["availability"][0]["availableSpots"]
        assert after_unlock_avail == initial_avail


def test_booking_lifecycle_persistence_and_expiry_reaper(client: TestClient) -> None:
    token = _auth_token(client, "driver", "booker@test.in")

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
            "event_id": "evt-nicco",
            "event_name": "Nicco Park Live Concert",
            "event_venue": "Salt Lake Sector IV Grounds",
            "event_date": "Sat, Nov 28",
            "event_time": "07:00 PM – 11:30 PM",
        },
    )
    assert booking_resp.status_code == 200
    booking = booking_resp.json()["booking"]
    assert booking["phase"] == "holding"
    assert booking["eventId"] == "evt-nicco"
    assert booking["eventName"] == "Nicco Park Live Concert"
    assert booking["eventVenue"] == "Salt Lake Sector IV Grounds"
    assert booking["eventDate"] == "Sat, Nov 28"
    assert booking["eventTime"] == "07:00 PM – 11:30 PM"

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

    # Persistent history stored in DB
    hist = client.get("/api/v1/bookings/history", headers={"Authorization": f"Bearer {token}"})
    assert hist.status_code == 200
    historical_booking = next(
        h for h in hist.json()["history"] if h["id"] == booking["id"]
    )
    assert historical_booking["eventId"] == "evt-nicco"
    assert historical_booking["eventName"] == "Nicco Park Live Concert"

    # Expiry reaper test: acquire 1s TTL lock and verify reaper frees DB + Redis
    lock_resp = client.post(
        "/api/v1/locks",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "location_id": "quest-mall",
            "zone_id": zone["id"],
            "slot_id": avail_slot["id"],
            "ttl_seconds": 1,
        },
    )
    assert lock_resp.status_code == 200

    still_locked = True
    for _ in range(16):
        time.sleep(0.25)
        locks_now = client.get("/api/v1/locks").json()["locks"]
        locs_now = client.get("/api/v1/locations").json()["locations"]
        quest_now = next(l for l in locs_now if l["id"] == "quest-mall")
        zone_now = next(z for z in quest_now["zones"] if z["id"] == zone["id"])
        slot_now = next(s for s in zone_now["slots"] if s["id"] == avail_slot["id"])
        still_locked = slot_now["status"] != "available" or any(
            lk["locationId"] == "quest-mall" and lk["slotId"] == avail_slot["id"]
            for lk in locks_now
        )
        if not still_locked:
            break

    assert not still_locked


def test_role_portals_organizer_mall_govt_visibility(client: TestClient) -> None:
    org_token = _auth_token(client, "organizer", "riya@milanmela.in")
    mall_token = _auth_token(client, "mall", "ops@questmall.in")
    govt_token = _auth_token(client, "government", "inspector.roy@ktp.gov.in")
    drv_token = _auth_token(client, "driver", "+91 98300 41290")

    # Organizer creates event
    ev_resp = client.post(
        "/api/v1/organizer/events",
        headers={"Authorization": f"Bearer {org_token}"},
        json={
            "name": "Salt Lake Book Fair Lot",
            "date": "Sun",
            "time": "10:00 AM – 09:00 PM",
            "location_name": "Central Park",
            "price_per_hour": 55,
        },
    )
    assert ev_resp.status_code == 200
    ev_loc_id = ev_resp.json()["location"]["id"]

    # Mall updates pricing
    price_resp = client.post(
        "/api/v1/mall/pricing",
        headers={"Authorization": f"Bearer {mall_token}"},
        json={"location_id": "quest-mall", "price_per_hour": 75, "peak_multiplier": 1.4},
    )
    assert price_resp.status_code == 200
    assert price_resp.json()["location"]["pricePerHour"] == 75

    # Non-govt cannot publish govt zone -> 403
    bad_govt = client.post(
        "/api/v1/govt/zones",
        headers={"Authorization": f"Bearer {org_token}"},
        json={
            "name": "Unauthorized Curb",
            "neighborhood": "Park St",
            "capacity": 8,
            "price_per_hour": 30,
            "open_hours": "08:00-20:00",
            "coordinates": {"x": 40, "y": 40},
        },
    )
    assert bad_govt.status_code == 403

    # Govt publishes drivers_only zone
    govt_resp = client.post(
        "/api/v1/govt/zones",
        headers={"Authorization": f"Bearer {govt_token}"},
        json={
            "name": "Shyambazar Crossing Curb",
            "neighborhood": "Shyambazar",
            "capacity": 10,
            "price_per_hour": 30,
            "open_hours": "07:00-22:00",
            "coordinates": {"x": 44, "y": 18},
        },
    )
    assert govt_resp.status_code == 200
    govt_loc_id = govt_resp.json()["location"]["id"]

    # Driver sees both organizer event and govt zone; Mall sees organizer event but NOT govt zone
    drv_locs = client.get("/api/v1/locations", headers={"Authorization": f"Bearer {drv_token}"}).json()["locations"]
    mall_locs = client.get("/api/v1/locations", headers={"Authorization": f"Bearer {mall_token}"}).json()["locations"]

    assert any(l["id"] == ev_loc_id for l in drv_locs)
    assert any(l["id"] == govt_loc_id for l in drv_locs)
    assert any(l["id"] == ev_loc_id for l in mall_locs)
    assert not any(l["id"] == govt_loc_id for l in mall_locs)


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


def test_advance_booking_cancellation_fee(client: TestClient) -> None:
    drv_token = _auth_token(client, "driver", "+91 98300 41290")

    # 1. Top up wallet with 500 for driver so advance booking payment succeeds
    topup_resp = client.post(
        "/api/v1/wallet/topup",
        headers={"Authorization": f"Bearer {drv_token}"},
        json={"amount": 500, "payment_method": "upi"},
    )
    assert topup_resp.status_code == 200

    # Lock an available slot in south-city-mall
    locs = client.get("/api/v1/locations").json()["locations"]
    mall = next(l for l in locs if l["id"] == "south-city-mall")
    zone = mall["zones"][0]
    avail = next(s for s in zone["slots"] if s["status"] == "available")

    lock_resp = client.post(
        "/api/v1/locks",
        headers={"Authorization": f"Bearer {drv_token}"},
        json={
            "location_id": "south-city-mall",
            "zone_id": zone["id"],
            "slot_id": avail["id"],
            "ttl_seconds": 60,
        },
    )
    assert lock_resp.status_code == 200
    lock_id = lock_resp.json()["lock"]["lockId"]

    # 2. Advance booking with total_amount = 80
    book_resp = client.post(
        "/api/v1/bookings",
        headers={"Authorization": f"Bearer {drv_token}"},
        json={
            "location_id": "south-city-mall",
            "zone_id": zone["id"],
            "slot_id": avail["id"],
            "lock_id": lock_id,
            "payment_method": "wallet",
            "booking_date": "Tomorrow, 29 Nov",
            "time_slot": "04:00 PM – 06:00 PM",
            "duration_hours": 2,
            "vehicle_number": "WB-02-CB-1122",
            "total_amount": 80,
        },
    )
    assert book_resp.status_code == 200
    booking_id = book_resp.json()["booking"]["id"]

    wallet_before = client.get(
        "/api/v1/wallet", headers={"Authorization": f"Bearer {drv_token}"}
    ).json()["balance"]

    # 3. Cancel advance booking -> 25% fee (20), 75% refund (60)
    cancel_resp = client.post(
        f"/api/v1/bookings/{booking_id}/cancel",
        headers={"Authorization": f"Bearer {drv_token}"},
    )
    assert cancel_resp.status_code == 200
    cancel_data = cancel_resp.json()
    assert cancel_data["booking"]["phase"] == "cancelled"
    assert cancel_data["cancellationFee"] == 20
    assert cancel_data["refundAmount"] == 60

    # 4. Check wallet credited with 60
    wallet_after = client.get(
        "/api/v1/wallet", headers={"Authorization": f"Bearer {drv_token}"}
    ).json()["balance"]
    assert wallet_after == wallet_before + 60

    # 5. Spot is released back to available
    locs_after = client.get("/api/v1/locations").json()["locations"]
    mall_after = next(l for l in locs_after if l["id"] == "south-city-mall")
    zone_after = next(z for z in mall_after["zones"] if z["id"] == zone["id"])
    slot_after = next(s for s in zone_after["slots"] if s["id"] == avail["id"])
    assert slot_after["status"] == "available"


def test_uber_h3_nearest_dispatch(client: TestClient) -> None:
    # Near Quest Mall coordinates
    resp = client.get("/api/v1/h3/nearest?lat=22.542&lng=88.363&mode=all")
    assert resp.status_code == 200
    data = resp.json()
    assert data["resolution"] == 8
    assert data["driverH3Cell"] == "883cf2c625fffff"
    assert data["nearestMatch"]["h3Ring"] == 0
    assert data["nearestMatch"]["isTatkalEligible"] is True
    assert any(m["location"]["id"] == "quest-mall" and m["h3Ring"] == 0 for m in data["rankedMatches"])

    # Tatkal mode query strictly filters to Ring 0 & Ring 1 (<=1km)
    tatkal_resp = client.get("/api/v1/h3/nearest?lat=22.542&lng=88.363&mode=tatkal")
    assert tatkal_resp.status_code == 200
    tatkal_data = tatkal_resp.json()
    assert len(tatkal_data["rankedMatches"]) >= 1
    assert all(m["isTatkalEligible"] for m in tatkal_data["rankedMatches"])


