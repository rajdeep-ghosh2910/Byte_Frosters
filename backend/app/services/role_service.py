from __future__ import annotations

import json
import time
import uuid
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..db_models import (
    BookingModel,
    MallCameraModel,
    OrganizerEventModel,
    ParkingLocationModel,
    ParkingSlotModel,
    ParkingZoneModel,
    PaymentAuthorisationModel,
    TrafficSignalCamModel,
    UserModel,
    WalletTransactionModel,
)
from ..models import AuthorisePaymentRequest
from ..redis_layer import redis_layer
from .booking_service import BookingService


class RoleService:
    """
    Role-scoped backend operations across Driver, Event Organizer, Mall Facility,
    and Government (Traffic Authority) backed by PostgreSQL + Redis live cache.
    """

    @staticmethod
    async def _load_location_dict(
        session: AsyncSession, location_id: str
    ) -> Dict[str, Any]:
        stmt = (
            select(ParkingLocationModel)
            .where(ParkingLocationModel.id == location_id)
            .options(
                selectinload(ParkingLocationModel.zones).selectinload(
                    ParkingZoneModel.slots
                )
            )
        )
        loc = await session.scalar(stmt)
        if not loc:
            raise HTTPException(status_code=404, detail="Location not found")
        return loc.to_dict()

    @staticmethod
    async def sync_all_locations_to_redis(session: AsyncSession) -> None:
        stmt = select(ParkingLocationModel).options(
            selectinload(ParkingLocationModel.zones).selectinload(
                ParkingZoneModel.slots
            )
        )
        rows = (await session.scalars(stmt)).all()
        for loc in rows:
            await redis_layer.sync_location_availability(loc.to_dict())

    @staticmethod
    async def list_locations_for_role(
        session: AsyncSession, role: Optional[str]
    ) -> List[Dict[str, Any]]:
        stmt = select(ParkingLocationModel).options(
            selectinload(ParkingLocationModel.zones).selectinload(
                ParkingZoneModel.slots
            )
        )
        if role in ("organizer", "mall"):
            stmt = stmt.where(ParkingLocationModel.visible_to != "drivers_only")
        rows = (await session.scalars(stmt)).all()
        return [loc.to_dict() for loc in rows]

    @staticmethod
    async def get_location(
        session: AsyncSession, location_id: str, role: Optional[str] = None
    ) -> Dict[str, Any]:
        stmt = (
            select(ParkingLocationModel)
            .where(ParkingLocationModel.id == location_id)
            .options(
                selectinload(ParkingLocationModel.zones).selectinload(
                    ParkingZoneModel.slots
                )
            )
        )
        loc = await session.scalar(stmt)
        if not loc:
            raise HTTPException(status_code=404, detail="Location not found")
        if loc.visible_to == "drivers_only" and role in ("organizer", "mall"):
            raise HTTPException(
                status_code=403,
                detail="Traffic Authority roadside zones are visible to Drivers only",
            )
        return loc.to_dict()

    # --- DRIVER ---
    @staticmethod
    async def get_driver_bookings(
        session: AsyncSession, holder_id: str
    ) -> Dict[str, Any]:
        rows = (
            await session.scalars(
                select(BookingModel)
                .where(BookingModel.holder_id == holder_id)
                .order_by(BookingModel.created_at_ms.desc())
            )
        ).all()
        items = [r.to_dict() for r in rows]
        active = next(
            (b for b in items if b["phase"] in ("holding", "active")), None
        )
        history = [b for b in items if b["phase"] in ("completed", "expired")]
        return {"active": active, "history": history}

    @staticmethod
    async def get_wallet(session: AsyncSession, user_id: str) -> Dict[str, Any]:
        user = await session.get(UserModel, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        txns = (
            await session.scalars(
                select(WalletTransactionModel)
                .where(WalletTransactionModel.user_id == user_id)
                .order_by(WalletTransactionModel.created_at_ms.desc())
            )
        ).all()
        return {
            "balance": user.wallet_balance,
            "transactions": [
                {
                    "id": t.id,
                    "title": t.title,
                    "subtitle": t.subtitle,
                    "amount": t.amount,
                    "type": t.txn_type,
                    "timestamp": t.timestamp_label,
                }
                for t in txns
            ],
        }

    @staticmethod
    async def top_up_wallet(
        session: AsyncSession, user_id: str, amount: int
    ) -> Dict[str, Any]:
        user = await session.get(UserModel, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        now_ms = int(time.time() * 1000)
        user.wallet_balance += amount
        txn = WalletTransactionModel(
            id=f"txn-{uuid.uuid4().hex[:8]}",
            user_id=user_id,
            title="UPI Wallet Top-up",
            subtitle="Instant Persistent Credit",
            amount=amount,
            txn_type="credit",
            timestamp_label="Just now",
            created_at_ms=now_ms,
        )
        session.add(txn)
        await session.commit()
        return {"balance": user.wallet_balance, "amount": amount}

    @staticmethod
    async def authorise_payment(
        session: AsyncSession, *, user_id: str, payload: AuthorisePaymentRequest
    ) -> Dict[str, Any]:
        user = await session.get(UserModel, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        method = payload.payment_method
        if method == "upi":
            upi = (payload.upi_id or "").strip()
            if "@" not in upi or len(upi) < 5 or upi.startswith("@") or upi.endswith("@"):
                raise HTTPException(
                    status_code=400, detail="Enter a valid UPI ID (e.g. name@okaxis)."
                )
            pin = (payload.upi_pin or "").strip()
            if len(pin) not in (4, 6) or not pin.isdigit():
                raise HTTPException(
                    status_code=400,
                    detail="Enter your 4 or 6 digit UPI PIN to authorise payment.",
                )
            if pin in ("0000", "000000"):
                raise HTTPException(
                    status_code=402,
                    detail="UPI PIN declined by issuing bank. Use valid demo PIN 4829.",
                )
            masked = upi
        elif method == "card":
            cvv = (payload.card_cvv or "").strip()
            otp = (payload.card_otp or "").strip()
            if len(cvv) != 3 or not cvv.isdigit():
                raise HTTPException(
                    status_code=400, detail="Enter a valid 3-digit card CVV."
                )
            if len(otp) != 6 or not otp.isdigit():
                raise HTTPException(
                    status_code=400,
                    detail="Enter the 6-digit 3D-Secure OTP to authorise card payment.",
                )
            if otp == "000000":
                raise HTTPException(
                    status_code=402,
                    detail="3D-Secure bank OTP rejected. Use valid demo OTP 482910.",
                )
            masked = f"•••• {payload.card_last4 or '4821'}"
        else:
            if not payload.wallet_confirm:
                raise HTTPException(
                    status_code=400,
                    detail="Confirm ParkView Wallet debit to authorise payment.",
                )
            if user.wallet_balance < payload.amount:
                raise HTTPException(
                    status_code=402,
                    detail=f"Insufficient wallet balance (₹{user.wallet_balance} available, ₹{payload.amount} required). Top up wallet or use UPI/Card.",
                )
            masked = f"ParkView Wallet (₹{user.wallet_balance})"

        now_ms = int(time.time() * 1000)
        row = PaymentAuthorisationModel(
            id=f"PAY-AUTH-{uuid.uuid4().hex[:8].upper()}",
            user_id=user_id,
            location_id=payload.location_id,
            zone_id=payload.zone_id,
            slot_id=payload.slot_id,
            payment_method=method,
            amount=payload.amount,
            masked_instrument=masked,
            auth_code=f"AUTH{uuid.uuid4().hex[:6].upper()}",
            status="authorized",
            created_at_ms=now_ms,
        )
        session.add(row)
        await session.commit()
        await session.refresh(row)
        return {
            "authorisation": row.to_dict(),
            "walletBalance": user.wallet_balance,
        }

    # --- ORGANIZER ---
    @staticmethod
    async def list_organizer_events(session: AsyncSession) -> List[Dict[str, Any]]:
        rows = (await session.scalars(select(OrganizerEventModel))).all()
        return [r.to_dict() for r in rows]

    @staticmethod
    async def create_organizer_event(
        session: AsyncSession,
        *,
        owner_user_id: str,
        name: str,
        date: str,
        time_str: str,
        location_name: str,
        price_per_hour: int,
    ) -> Dict[str, Any]:
        loc_id = f"evt-loc-{uuid.uuid4().hex[:6]}"
        zone_id = f"{loc_id}-z1"

        loc = ParkingLocationModel(
            id=loc_id,
            name=name,
            subtitle="Organizer Pop-up Event Lot",
            category="event",
            neighborhood=location_name,
            address=f"{location_name}, Kolkata",
            distance_km=3.1,
            walk_minutes=3,
            walk_destination=f"{name} Main Gate",
            price_per_hour=price_per_hour,
            min_hours=1,
            rating=4.7,
            total_spots=24,
            available_spots=24,
            visible_to="all",
            coord_x=64.0,
            coord_y=62.0,
            open_hours=time_str,
            event_date=f"{date} • {time_str}",
            features_json=json.dumps(["Pop-up Event Grid", "Marshals On-Site"]),
            image_gradient="from-orange-950 via-amber-900 to-stone-900",
            owner_user_id=owner_user_id,
        )
        zone = ParkingZoneModel(
            id=zone_id,
            location_id=loc_id,
            label="Captured Turf — Zone A",
            short_label="Zone A",
            rows=4,
            cols=6,
            aisle_after_rows_json=json.dumps([1]),
            entry_label="Event Gate 1 IN",
            exit_label="Service Exit OUT",
        )
        for idx in range(24):
            r, c = divmod(idx, 6)
            sid = f"{chr(65 + r)}{c + 1:02d}"
            zone.slots.append(
                ParkingSlotModel(
                    pk_id=f"{loc_id}:{zone_id}:{sid}",
                    id=sid,
                    zone_id=zone_id,
                    location_id=loc_id,
                    row_idx=r,
                    col_idx=c,
                    status="available",
                    size="standard",
                )
            )
        loc.zones.append(zone)

        ev = OrganizerEventModel(
            id=f"evt-{uuid.uuid4().hex[:6]}",
            owner_user_id=owner_user_id,
            name=name,
            date_label=date,
            time_label=time_str,
            location_name=location_name,
            location_id=loc_id,
            price_per_hour=price_per_hour,
            spots_created=24,
            booked_count=0,
            earnings_today=0,
            status="upcoming",
        )
        session.add(loc)
        session.add(ev)
        await session.commit()
        await session.refresh(ev)

        loc_dict = await RoleService._load_location_dict(session, loc_id)
        await redis_layer.sync_location_availability(loc_dict)
        return {"location": loc_dict, "event": ev.to_dict()}

    @staticmethod
    async def save_captured_zone(
        session: AsyncSession, location_id: str, zone_payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        loc = await session.get(ParkingLocationModel, location_id)
        if not loc:
            raise HTTPException(status_code=404, detail="Location not found")

        # Replace existing zones with newly captured AR/OpenCV zone
        loc.zones.clear()
        await session.flush()

        zone_id = str(zone_payload.get("id") or f"{location_id}-ar")
        new_zone = ParkingZoneModel(
            id=zone_id,
            location_id=location_id,
            label=str(zone_payload.get("label") or "AR Captured Grid"),
            short_label=str(zone_payload.get("shortLabel") or "AR Turf"),
            rows=int(zone_payload.get("rows") or 4),
            cols=int(zone_payload.get("cols") or 6),
            aisle_after_rows_json=json.dumps(zone_payload.get("aisleAfterRows", [1])),
            entry_label=str(zone_payload.get("entryLabel") or "Captured Gate IN"),
            exit_label=str(zone_payload.get("exitLabel") or "Service Exit OUT"),
        )
        slots_in = zone_payload.get("slots", [])
        for s in slots_in:
            sid = str(s["id"])
            new_zone.slots.append(
                ParkingSlotModel(
                    pk_id=f"{location_id}:{zone_id}:{sid}",
                    id=sid,
                    zone_id=zone_id,
                    location_id=location_id,
                    row_idx=int(s.get("row", 0)),
                    col_idx=int(s.get("col", 0)),
                    status=str(s.get("status", "available")),
                    size=str(s.get("size", "standard")),
                )
            )
        loc.zones.append(new_zone)
        await BookingService._recompute_location_counts(session, loc)

        events = (
            await session.scalars(
                select(OrganizerEventModel).where(
                    OrganizerEventModel.location_id == location_id
                )
            )
        ).all()
        for ev in events:
            ev.spots_created = len(slots_in)

        await session.commit()
        loc_dict = await RoleService._load_location_dict(session, location_id)
        await redis_layer.sync_location_availability(loc_dict)
        return loc_dict

    @staticmethod
    async def toggle_slot_blocked(
        session: AsyncSession, location_id: str, zone_id: str, slot_id: str
    ) -> Dict[str, Any]:
        loc, _, slot = await BookingService._get_validated_entities(
            session, location_id=location_id, zone_id=zone_id, slot_id=slot_id
        )
        slot.status = "available" if slot.status == "blocked" else "blocked"
        slot.held_until_ms = None
        slot.locked_by_user_id = None
        slot.active_lock_id = None
        slot.version += 1
        await redis_layer.force_clear_lock(location_id, zone_id, slot_id)
        await BookingService._recompute_location_counts(session, loc)
        await session.commit()
        loc_dict = await RoleService._load_location_dict(session, location_id)
        await redis_layer.sync_location_availability(loc_dict)
        return slot.to_dict()

    # --- MALL ---
    @staticmethod
    async def list_mall_cameras(session: AsyncSession) -> List[Dict[str, Any]]:
        rows = (await session.scalars(select(MallCameraModel))).all()
        return [r.to_dict() for r in rows]

    @staticmethod
    async def add_mall_camera(
        session: AsyncSession,
        *,
        owner_user_id: str,
        name: str,
        zone_label: str,
        rtsp_url: str,
        status: str,
        total_bays: int,
    ) -> Dict[str, Any]:
        cam = MallCameraModel(
            id=f"cam-{uuid.uuid4().hex[:6]}",
            owner_user_id=owner_user_id,
            location_id="quest-mall",
            name=name,
            zone_label=zone_label,
            rtsp_url=rtsp_url,
            status=status,
            detected_cars=total_bays // 3,
            total_bays=total_bays,
            last_ping="Just connected",
        )
        session.add(cam)
        await session.commit()
        await session.refresh(cam)
        return cam.to_dict()

    @staticmethod
    async def update_mall_pricing(
        session: AsyncSession,
        *,
        location_id: str,
        price_per_hour: int,
        peak_multiplier: float,
    ) -> Dict[str, Any]:
        loc = await session.get(ParkingLocationModel, location_id)
        if not loc:
            raise HTTPException(status_code=404, detail="Location not found")
        loc.price_per_hour = price_per_hour
        loc.peak_multiplier = peak_multiplier
        await session.commit()
        loc_dict = await RoleService._load_location_dict(session, location_id)
        await redis_layer.sync_location_availability(loc_dict)
        return loc_dict

    @staticmethod
    async def apply_vision_detections(
        session: AsyncSession,
        *,
        location_id: str,
        zone_id: str,
        boxes: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        loc = await session.get(ParkingLocationModel, location_id)
        zone = await session.get(ParkingZoneModel, zone_id)
        if not loc or not zone or zone.location_id != location_id:
            raise HTTPException(status_code=404, detail="Target location or zone not found")

        box_map = {b["id"]: b["status"] for b in boxes}
        for slot in zone.slots:
            if slot.active_lock_id or slot.status == "blocked":
                continue
            detected = box_map.get(slot.id)
            if detected == "occupied":
                slot.status = "taken"
            elif detected == "free":
                slot.status = "available"

        await BookingService._recompute_location_counts(session, loc)
        await session.commit()
        loc_dict = await RoleService._load_location_dict(session, location_id)
        await redis_layer.sync_location_availability(loc_dict)
        return loc_dict

    # --- GOVERNMENT ---
    @staticmethod
    async def list_traffic_cams(session: AsyncSession) -> List[Dict[str, Any]]:
        rows = (await session.scalars(select(TrafficSignalCamModel))).all()
        return [r.to_dict() for r in rows]

    @staticmethod
    async def publish_govt_zone(
        session: AsyncSession,
        *,
        owner_user_id: str,
        name: str,
        neighborhood: str,
        capacity: int,
        price_per_hour: int,
        open_hours: str,
        coordinates: Dict[str, Any],
    ) -> Dict[str, Any]:
        loc_id = f"govt-{uuid.uuid4().hex[:6]}"
        cols = min(8, max(4, (capacity + 1) // 2))
        rows = (capacity + cols - 1) // cols
        zone_id = f"{loc_id}-z1"

        loc = ParkingLocationModel(
            id=loc_id,
            name=name,
            subtitle="Kolkata Traffic Authority Regulated Zone",
            category="govt",
            neighborhood=neighborhood,
            address=f"{neighborhood}, Kolkata",
            distance_km=1.5,
            walk_minutes=2,
            walk_destination=neighborhood,
            price_per_hour=price_per_hour,
            min_hours=1,
            rating=4.5,
            total_spots=capacity,
            available_spots=capacity,
            visible_to="drivers_only",
            coord_x=float(coordinates.get("x", 50)),
            coord_y=float(coordinates.get("y", 50)),
            open_hours=open_hours,
            features_json=json.dumps(
                ["Traffic Authority Verified", "Signal CCTV Monitored", "Drivers Only"]
            ),
            image_gradient="from-slate-900 via-slate-800 to-amber-950",
            owner_user_id=owner_user_id,
        )
        zone = ParkingZoneModel(
            id=zone_id,
            location_id=loc_id,
            label=f"{neighborhood} — Roadside Curb Strip",
            short_label="Curb A",
            rows=rows,
            cols=cols,
            aisle_after_rows_json=json.dumps([0]),
            entry_label="Main Approach",
            exit_label="Signal Exit",
        )
        for idx in range(capacity):
            r, c = divmod(idx, cols)
            sid = f"G-{chr(65 + r)}{c + 1:02d}"
            zone.slots.append(
                ParkingSlotModel(
                    pk_id=f"{loc_id}:{zone_id}:{sid}",
                    id=sid,
                    zone_id=zone_id,
                    location_id=loc_id,
                    row_idx=r,
                    col_idx=c,
                    status="available",
                    size="standard",
                )
            )
        loc.zones.append(zone)
        session.add(loc)
        await session.commit()
        loc_dict = await RoleService._load_location_dict(session, loc_id)
        await redis_layer.sync_location_availability(loc_dict)
        return loc_dict
