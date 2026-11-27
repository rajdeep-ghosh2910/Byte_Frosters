from __future__ import annotations

import asyncio
import contextlib
import time
from typing import Any, Dict, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .auth import (
    auth_store,
    get_current_user,
    get_optional_user,
    issue_token,
    to_user_profile,
)
from .cv_auth import analyze_face_image, generate_demo_face_image
from .cv_vision import analyze_parking_frame
from .models import (
    AcquireLockRequest,
    AddMallCameraRequest,
    AuthResponse,
    CreateBookingRequest,
    CreateOrganizerEventRequest,
    FaceAuthRequest,
    FaceCheckRequest,
    ForgotRequest,
    LoginRequest,
    PublishGovtZoneRequest,
    RegisterRequest,
    SaveCapturedZoneRequest,
    ToggleSlotBlockRequest,
    UpdateMallPricingRequest,
    VisionAnalyzeRequest,
    WalletTopUpRequest,
)
from .seed_data import recompute_availability
from .state import state_manager
from .ws import SlotWebSocketManager

ws_manager = SlotWebSocketManager()


async def _lock_expiry_reaper() -> None:
    """Background loop that expires temporary slot locks & 15-min holds and broadcasts over WebSocket."""
    while True:
        try:
            expired = await state_manager.reap_expired_locks()
            for lk in expired:
                await ws_manager.broadcast(
                    "lock_expired",
                    {
                        "lock": lk,
                        "locationId": lk["locationId"],
                        "zoneId": lk["zoneId"],
                        "slotId": lk["slotId"],
                        "status": "available",
                    },
                )
        except Exception:
            pass
        await asyncio.sleep(1.0)


@contextlib.asynccontextmanager
async def lifespan(_: FastAPI):
    reaper_task = asyncio.create_task(_lock_expiry_reaper())
    try:
        yield
    finally:
        reaper_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await reaper_task


app = FastAPI(
    title="ParkView API",
    version="1.0.0",
    description="FastAPI REST + WebSocket + OpenCV Auth & Vision backend for ParkView",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/v1/health")
async def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "parkview-fastapi",
        "active_locks": len(state_manager.get_active_locks_list()),
        "ws_clients": ws_manager.active_count,
    }


# ---------------------------------------------------------------------------
# AUTHENTICATION + OPENCV FACE VERIFICATION
# ---------------------------------------------------------------------------


@app.post("/api/v1/auth/login", response_model=AuthResponse)
async def login(payload: LoginRequest) -> AuthResponse:
    user, cv_result = auth_store.authenticate(
        role=payload.role,
        identifier=payload.identifier,
        secret=payload.secret,
        use_otp=payload.use_otp,
        full_name=payload.full_name,
        face_image_b64=payload.face_image_b64,
    )
    token = issue_token(user)
    return AuthResponse(
        access_token=token,
        expires_in=60 * 60 * 12,
        user=to_user_profile(user),
        cv_verification=cv_result,
    )


@app.post("/api/v1/auth/register", response_model=AuthResponse)
async def register(payload: RegisterRequest) -> AuthResponse:
    user, cv_result = auth_store.register(
        role=payload.role,
        identifier=payload.identifier,
        secret=payload.secret,
        full_name=payload.full_name,
        face_image_b64=payload.face_image_b64,
    )
    token = issue_token(user)
    return AuthResponse(
        access_token=token,
        expires_in=60 * 60 * 12,
        user=to_user_profile(user),
        cv_verification=cv_result,
    )


@app.post("/api/v1/auth/forgot")
async def forgot_password(payload: ForgotRequest) -> Dict[str, Any]:
    return {
        "ok": True,
        "message": f"Recovery OTP dispatched for {payload.role} ({payload.identifier})",
    }


@app.get("/api/v1/auth/me")
async def auth_me(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    return {"user": to_user_profile(user).model_dump()}


@app.post("/api/v1/auth/face-check")
async def face_check(payload: FaceCheckRequest) -> Dict[str, Any]:
    """Run OpenCV Haar-cascade face + eye + sharpness check on a webcam frame without logging in."""
    res = analyze_face_image(payload.face_image_b64)
    res.pop("descriptor", None)
    return res


@app.get("/api/v1/auth/demo-face")
async def get_demo_face(seed: str = Query(default="parkview-driver")) -> Dict[str, str]:
    """Generate a synthetic frontal face image for testing OpenCV auth without a webcam."""
    return {"face_image_b64": generate_demo_face_image(seed)}


@app.post("/api/v1/auth/face-verify", response_model=AuthResponse)
async def face_verify_login(payload: FaceAuthRequest) -> AuthResponse:
    user, cv_result = auth_store.verify_face_login(
        role=payload.role,
        identifier=payload.identifier,
        face_image_b64=payload.face_image_b64,
        full_name=payload.full_name,
    )
    token = issue_token(user)
    return AuthResponse(
        access_token=token,
        expires_in=60 * 60 * 12,
        user=to_user_profile(user),
        cv_verification=cv_result,
    )


@app.post("/api/v1/auth/face-enroll")
async def face_enroll(
    payload: FaceCheckRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    cv_result = auth_store.enroll_face(user["id"], payload.face_image_b64)
    return {"ok": True, "cv_verification": cv_result, "user": to_user_profile(user).model_dump()}


# ---------------------------------------------------------------------------
# LOCATIONS, TEMPORARY SLOT LOCKS & BOOKINGS
# ---------------------------------------------------------------------------


@app.get("/api/v1/locations")
async def list_locations(
    user: Optional[Dict[str, Any]] = Depends(get_optional_user),
    role: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    effective_role = user["role"] if user else role
    return {
        "locations": state_manager.get_locations_for_role(effective_role),
        "activeLocks": state_manager.get_active_locks_list(),
    }


@app.get("/api/v1/locations/{location_id}")
async def get_location(location_id: str) -> Dict[str, Any]:
    loc = next((l for l in state_manager.locations if l["id"] == location_id), None)
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    return {"location": loc}


@app.get("/api/v1/locks")
async def list_locks() -> Dict[str, Any]:
    return {"locks": state_manager.get_active_locks_list()}


@app.post("/api/v1/locks")
async def acquire_lock(
    payload: AcquireLockRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    lock_rec = await state_manager.acquire_temporary_lock(
        location_id=payload.location_id,
        zone_id=payload.zone_id,
        slot_id=payload.slot_id,
        holder_id=user["id"],
        ttl_seconds=payload.ttl_seconds,
        lock_type="checkout",
    )
    await ws_manager.broadcast(
        "slot_locked",
        {
            "lock": lock_rec,
            "locationId": payload.location_id,
            "zoneId": payload.zone_id,
            "slotId": payload.slot_id,
            "status": "held",
            "heldUntil": lock_rec["expiresAt"],
        },
    )
    return {"lock": lock_rec}


@app.delete("/api/v1/locks/{lock_id}")
async def release_lock(
    lock_id: str, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    released = await state_manager.release_temporary_lock(lock_id, user["id"])
    if not released:
        return {"ok": True, "released": False}
    await ws_manager.broadcast(
        "slot_unlocked",
        {
            "lock": released,
            "locationId": released["locationId"],
            "zoneId": released["zoneId"],
            "slotId": released["slotId"],
            "status": "available",
        },
    )
    return {"ok": True, "released": True, "lock": released}


@app.post("/api/v1/bookings")
async def create_booking(
    payload: CreateBookingRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    booking, lock_rec = await state_manager.create_and_confirm_booking(
        holder_id=user["id"],
        location_id=payload.location_id,
        zone_id=payload.zone_id,
        slot_id=payload.slot_id,
        payment_method=payload.payment_method,
        hold_speed_multiplier=payload.hold_speed_multiplier,
        lock_id=payload.lock_id,
    )
    await ws_manager.broadcast(
        "slot_locked",
        {
            "lock": lock_rec,
            "bookingId": booking["id"],
            "locationId": payload.location_id,
            "zoneId": payload.zone_id,
            "slotId": payload.slot_id,
            "status": "held",
            "heldUntil": lock_rec["expiresAt"],
        },
    )
    return {"booking": booking, "lock": lock_rec}


@app.post("/api/v1/bookings/{booking_id}/arrive")
async def arrive_booking(
    booking_id: str, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    booking = await state_manager.mark_arrived(booking_id, user["id"])
    await ws_manager.broadcast(
        "slot_updated",
        {
            "locationId": booking["locationId"],
            "zoneId": booking["zoneId"],
            "slotId": booking["slotId"],
            "status": "taken",
            "booking": booking,
        },
    )
    return {"booking": booking}


@app.post("/api/v1/bookings/{booking_id}/expire")
async def expire_booking(
    booking_id: str, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    booking = await state_manager.expire_booking_hold(booking_id, user["id"])
    await ws_manager.broadcast(
        "lock_expired",
        {
            "locationId": booking["locationId"],
            "zoneId": booking["zoneId"],
            "slotId": booking["slotId"],
            "status": "available",
            "booking": booking,
        },
    )
    return {"booking": booking}


@app.post("/api/v1/bookings/{booking_id}/exit")
async def exit_booking(
    booking_id: str,
    extra_demo_minutes: int = Query(default=0, ge=0),
    user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    booking = await state_manager.complete_session(
        booking_id, user["id"], extra_demo_minutes=extra_demo_minutes
    )
    await ws_manager.broadcast(
        "slot_updated",
        {
            "locationId": booking["locationId"],
            "zoneId": booking["zoneId"],
            "slotId": booking["slotId"],
            "status": "available",
            "booking": booking,
        },
    )
    return {"booking": booking}


@app.get("/api/v1/bookings/history")
async def booking_history(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    items = [b for b in state_manager.booking_history if b.get("holderId") == user["id"]]
    return {"history": items}


# ---------------------------------------------------------------------------
# OPENCV PARKING BAY VISION + ORGANIZER / MALL / GOVT / WALLET ENDPOINTS
# ---------------------------------------------------------------------------


@app.post("/api/v1/vision/detect-slots")
async def vision_detect_slots(payload: VisionAnalyzeRequest) -> Dict[str, Any]:
    slot_ids = None
    if payload.location_id and payload.zone_id:
        loc = next((l for l in state_manager.locations if l["id"] == payload.location_id), None)
        zone = next((z for z in loc["zones"] if z["id"] == payload.zone_id), None) if loc else None
        if zone:
            slot_ids = [s["id"] for s in zone["slots"]]

    result = analyze_parking_frame(
        payload.image_b64,
        rows=payload.rows,
        cols=payload.cols,
        slot_ids=slot_ids,
    )

    if payload.apply_to_zone and payload.location_id and payload.zone_id:
        updated_loc = await state_manager.apply_vision_detections(
            payload.location_id, payload.zone_id, result["boxes"]
        )
        await ws_manager.broadcast(
            "vision_update",
            {
                "locationId": payload.location_id,
                "zoneId": payload.zone_id,
                "location": updated_loc,
                "occupiedBays": result["occupied_bays"],
                "availableBays": result["available_bays"],
            },
        )
    return result


@app.post("/api/v1/organizer/events")
async def create_organizer_event(
    payload: CreateOrganizerEventRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    loc_id = f"evt-loc-{int(time.time()) % 100000}"
    zone_id = f"{loc_id}-z1"
    slots = []
    for idx in range(24):
        r, c = divmod(idx, 6)
        slots.append(
            {
                "id": f"{chr(65 + r)}{c + 1:02d}",
                "zoneId": zone_id,
                "row": r,
                "col": c,
                "status": "available",
                "size": "standard",
            }
        )
    new_loc = recompute_availability(
        {
            "id": loc_id,
            "name": payload.name,
            "subtitle": "Organizer Pop-up Event Lot",
            "category": "event",
            "neighborhood": payload.location_name,
            "address": f"{payload.location_name}, Kolkata",
            "distanceKm": 3.1,
            "walkMinutes": 3,
            "walkDestination": f"{payload.name} Main Gate",
            "pricePerHour": payload.price_per_hour,
            "minHours": 1,
            "rating": 4.7,
            "visibleTo": "all",
            "coordinates": {"x": 64, "y": 62},
            "openHours": payload.time,
            "eventDate": f"{payload.date} • {payload.time}",
            "features": ["Pop-up Event Grid", "Marshals On-Site"],
            "imageGradient": "from-orange-950 via-amber-900 to-stone-900",
            "zones": [
                {
                    "id": zone_id,
                    "label": "Captured Turf — Zone A",
                    "shortLabel": "Zone A",
                    "rows": 4,
                    "cols": 6,
                    "aisleAfterRows": [1],
                    "entryLabel": "Event Gate 1 IN",
                    "exitLabel": "Service Exit OUT",
                    "slots": slots,
                }
            ],
        }
    )
    new_event = {
        "id": f"evt-{int(time.time()) % 100000}",
        "name": payload.name,
        "date": payload.date,
        "time": payload.time,
        "locationName": payload.location_name,
        "locationId": loc_id,
        "pricePerHour": payload.price_per_hour,
        "spotsCreated": 24,
        "bookedCount": 0,
        "earningsToday": 0,
        "status": "upcoming",
    }
    state_manager.locations.insert(0, new_loc)
    state_manager.organizer_events.insert(0, new_event)
    await ws_manager.broadcast("location_added", {"location": new_loc})
    return {"location": new_loc, "event": new_event}


@app.put("/api/v1/organizer/events/{location_id}/zone")
async def save_captured_zone(
    location_id: str,
    payload: SaveCapturedZoneRequest,
    user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    loc = next((l for l in state_manager.locations if l["id"] == location_id), None)
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    loc["zones"] = [payload.zone]
    recompute_availability(loc)
    for ev in state_manager.organizer_events:
        if ev["locationId"] == location_id:
            ev["spotsCreated"] = len(payload.zone.get("slots", []))
    await ws_manager.broadcast("location_updated", {"location": loc})
    return {"location": loc}


@app.post("/api/v1/organizer/slots/toggle-block")
async def toggle_slot_block(
    payload: ToggleSlotBlockRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    slot = await state_manager.toggle_slot_blocked(
        payload.location_id, payload.zone_id, payload.slot_id
    )
    await ws_manager.broadcast(
        "slot_updated",
        {
            "locationId": payload.location_id,
            "zoneId": payload.zone_id,
            "slotId": payload.slot_id,
            "status": slot["status"],
        },
    )
    return {"slot": slot}


@app.post("/api/v1/mall/cameras")
async def add_mall_camera(
    payload: AddMallCameraRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    cam = {
        "id": f"cam-{int(time.time()) % 10000}",
        "name": payload.name,
        "zoneLabel": payload.zone_label,
        "rtspUrl": payload.rtsp_url,
        "status": payload.status,
        "detectedCars": payload.total_bays // 3,
        "totalBays": payload.total_bays,
        "lastPing": "Just connected",
    }
    state_manager.mall_cameras.insert(0, cam)
    return {"camera": cam}


@app.post("/api/v1/mall/pricing")
async def update_mall_pricing(
    payload: UpdateMallPricingRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    loc = next((l for l in state_manager.locations if l["id"] == payload.location_id), None)
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    loc["pricePerHour"] = payload.price_per_hour
    loc["peakMultiplier"] = payload.peak_multiplier
    await ws_manager.broadcast(
        "pricing_updated",
        {
            "locationId": payload.location_id,
            "pricePerHour": payload.price_per_hour,
            "peakMultiplier": payload.peak_multiplier,
        },
    )
    return {"location": loc}


@app.post("/api/v1/govt/zones")
async def publish_govt_zone(
    payload: PublishGovtZoneRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    if user["role"] != "government":
        raise HTTPException(status_code=403, detail="Only Traffic Authority accounts may publish govt zones")
    loc_id = f"govt-{int(time.time()) % 100000}"
    cols = min(8, max(4, (payload.capacity + 1) // 2))
    rows = (payload.capacity + cols - 1) // cols
    zone_id = f"{loc_id}-z1"
    slots = []
    for idx in range(payload.capacity):
        r, c = divmod(idx, cols)
        slots.append(
            {
                "id": f"G-{chr(65 + r)}{c + 1:02d}",
                "zoneId": zone_id,
                "row": r,
                "col": c,
                "status": "available",
                "size": "standard",
            }
        )
    new_loc = recompute_availability(
        {
            "id": loc_id,
            "name": payload.name,
            "subtitle": "Kolkata Traffic Authority Regulated Zone",
            "category": "govt",
            "neighborhood": payload.neighborhood,
            "address": f"{payload.neighborhood}, Kolkata",
            "distanceKm": 1.5,
            "walkMinutes": 2,
            "walkDestination": payload.neighborhood,
            "pricePerHour": payload.price_per_hour,
            "minHours": 1,
            "rating": 4.5,
            "visibleTo": "drivers_only",
            "coordinates": payload.coordinates,
            "openHours": payload.open_hours,
            "features": ["Traffic Authority Verified", "Signal CCTV Monitored", "Drivers Only"],
            "imageGradient": "from-slate-900 via-slate-800 to-amber-950",
            "zones": [
                {
                    "id": zone_id,
                    "label": f"{payload.neighborhood} — Roadside Curb Strip",
                    "shortLabel": "Curb A",
                    "rows": rows,
                    "cols": cols,
                    "aisleAfterRows": [0],
                    "entryLabel": "Main Approach",
                    "exitLabel": "Signal Exit",
                    "slots": slots,
                }
            ],
        }
    )
    state_manager.locations.insert(0, new_loc)
    await ws_manager.broadcast("location_added", {"location": new_loc})
    return {"location": new_loc}


@app.post("/api/v1/wallet/topup")
async def wallet_topup(
    payload: WalletTopUpRequest, user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    wallet = state_manager.wallets.setdefault(user["id"], {"balance": 840})
    wallet["balance"] += payload.amount
    return {"balance": wallet["balance"], "amount": payload.amount}


# ---------------------------------------------------------------------------
# REAL-TIME WEBSOCKET FOR SLOTS & TEMPORARY LOCKS
# ---------------------------------------------------------------------------


@app.websocket("/ws/slots")
async def slots_websocket(websocket: WebSocket) -> None:
    await ws_manager.connect(websocket)
    try:
        await ws_manager.send_personal(
            websocket,
            {
                "event": "snapshot",
                "data": {
                    "activeLocks": state_manager.get_active_locks_list(),
                    "timestamp": int(time.time() * 1000),
                },
            },
        )
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await ws_manager.send_personal(
                    websocket,
                    {"event": "pong", "data": {"ts": int(time.time() * 1000)}},
                )
    except WebSocketDisconnect:
        await ws_manager.disconnect(websocket)
    except Exception:
        await ws_manager.disconnect(websocket)
