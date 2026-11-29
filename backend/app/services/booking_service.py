from __future__ import annotations

import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import FAST_HOLD_DURATION_SECONDS, HOLD_DURATION_SECONDS
from ..db_models import (
    BookingModel,
    ParkingLocationModel,
    ParkingSlotModel,
    ParkingZoneModel,
    PaymentAuthorisationModel,
    UserModel,
    WalletTransactionModel,
)
from ..redis_layer import redis_layer


class BookingService:
    """
    Persistent Booking Service with Slot Validation + Expiry Engine:
    - Validates location/zone/slot existence, role visibility rules, and slot state
    - Coordinates atomic Redis temporary locks (`SET NX EX`) + PostgreSQL persistence
    - Manages 15-minute arrival holds, arrival check-in, extra-time exit billing,
      and background hold/lock expiration reaping.
    """

    @staticmethod
    def _now_ms() -> int:
        return int(time.time() * 1000)

    @staticmethod
    async def _recompute_location_counts(
        session: AsyncSession, location: ParkingLocationModel
    ) -> None:
        total = await session.scalar(
            select(func.count(ParkingSlotModel.pk_id)).where(
                ParkingSlotModel.location_id == location.id
            )
        )
        available = await session.scalar(
            select(func.count(ParkingSlotModel.pk_id)).where(
                ParkingSlotModel.location_id == location.id,
                ParkingSlotModel.status == "available",
            )
        )
        location.total_spots = int(total or 0)
        location.available_spots = int(available or 0)

    @staticmethod
    async def _get_validated_entities(
        session: AsyncSession,
        *,
        location_id: str,
        zone_id: str,
        slot_id: str,
        user_role: Optional[str] = None,
    ) -> Tuple[ParkingLocationModel, ParkingZoneModel, ParkingSlotModel]:
        location = await session.get(ParkingLocationModel, location_id)
        if not location:
            raise HTTPException(
                status_code=404, detail=f"Parking location '{location_id}' not found"
            )
        if location.visible_to == "drivers_only" and user_role in ("organizer", "mall"):
            raise HTTPException(
                status_code=403,
                detail="Traffic Authority roadside zones are visible to Drivers only",
            )

        zone = await session.get(ParkingZoneModel, zone_id)
        if not zone or zone.location_id != location_id:
            raise HTTPException(
                status_code=404,
                detail=f"Zone '{zone_id}' not found in location '{location_id}'",
            )

        pk_id = f"{location_id}:{zone_id}:{slot_id}"
        slot = await session.get(ParkingSlotModel, pk_id)
        if not slot:
            raise HTTPException(
                status_code=404,
                detail=f"Parking slot '{slot_id}' not found in zone '{zone_id}'",
            )

        return location, zone, slot

    @classmethod
    async def acquire_temporary_lock(
        cls,
        session: AsyncSession,
        *,
        location_id: str,
        zone_id: str,
        slot_id: str,
        holder_id: str,
        user_role: Optional[str],
        ttl_seconds: int = 120,
        lock_type: str = "checkout",
    ) -> Dict[str, Any]:
        location, _, slot = await cls._get_validated_entities(
            session,
            location_id=location_id,
            zone_id=zone_id,
            slot_id=slot_id,
            user_role=user_role,
        )

        now_ms = cls._now_ms()
        # Reap stale DB hold if expired before validation
        if (
            slot.status == "held"
            and slot.held_until_ms is not None
            and slot.held_until_ms <= now_ms
        ):
            slot.status = "available"
            slot.held_until_ms = None
            slot.locked_by_user_id = None
            slot.active_lock_id = None
            await redis_layer.force_clear_lock(location_id, zone_id, slot_id)

        if slot.status in ("blocked", "taken"):
            raise HTTPException(
                status_code=409,
                detail=f"Slot {slot_id} is currently {slot.status} and cannot be locked",
            )
        if (
            slot.status == "held"
            and slot.locked_by_user_id
            and slot.locked_by_user_id != holder_id
        ):
            raise HTTPException(
                status_code=409,
                detail=f"Slot {slot_id} is temporarily locked by another driver",
            )

        acquired, lock_rec = await redis_layer.acquire_lock(
            location_id=location_id,
            zone_id=zone_id,
            slot_id=slot_id,
            holder_id=holder_id,
            lock_type=lock_type,
            ttl_seconds=ttl_seconds,
        )
        if not acquired:
            raise HTTPException(
                status_code=409,
                detail=f"Slot {slot_id} is temporarily locked by another driver",
            )

        was_available = slot.status == "available"
        slot.status = "held"
        slot.held_until_ms = lock_rec["expiresAt"]
        slot.locked_by_user_id = holder_id
        slot.active_lock_id = lock_rec["lockId"]
        slot.version += 1

        await cls._recompute_location_counts(session, location)
        await session.commit()

        await redis_layer.update_slot_status_cache(
            location_id,
            zone_id,
            slot_id,
            "held",
            available_delta=-1 if was_available else 0,
        )
        return lock_rec

    @classmethod
    async def release_temporary_lock(
        cls,
        session: AsyncSession,
        *,
        lock_id: str,
        holder_id: str,
    ) -> Optional[Dict[str, Any]]:
        slot = await session.scalar(
            select(ParkingSlotModel).where(ParkingSlotModel.active_lock_id == lock_id)
        )
        if not slot:
            # Check Redis in case DB already cleared
            active_locks = await redis_layer.list_active_locks()
            match = next((l for l in active_locks if l["lockId"] == lock_id), None)
            if not match:
                return None
            if match["holderId"] != holder_id:
                raise HTTPException(status_code=403, detail="Cannot release another user's lock")
            await redis_layer.release_lock(
                match["locationId"], match["zoneId"], match["slotId"], holder_id, lock_id
            )
            return match

        if slot.locked_by_user_id and slot.locked_by_user_id != holder_id:
            raise HTTPException(status_code=403, detail="Cannot release another user's lock")

        lock_info = {
            "lockId": lock_id,
            "locationId": slot.location_id,
            "zoneId": slot.zone_id,
            "slotId": slot.id,
            "holderId": holder_id,
        }

        await redis_layer.release_lock(
            slot.location_id, slot.zone_id, slot.id, holder_id, lock_id
        )

        was_held = slot.status == "held"
        if was_held:
            slot.status = "available"
        slot.held_until_ms = None
        slot.locked_by_user_id = None
        slot.active_lock_id = None
        slot.version += 1

        location = await session.get(ParkingLocationModel, slot.location_id)
        if location:
            await cls._recompute_location_counts(session, location)
        await session.commit()

        if was_held:
            await redis_layer.update_slot_status_cache(
                slot.location_id, slot.zone_id, slot.id, "available", available_delta=1
            )
        return lock_info

    @classmethod
    async def create_and_confirm_booking(
        cls,
        session: AsyncSession,
        *,
        holder_id: str,
        user_role: Optional[str],
        location_id: str,
        zone_id: str,
        slot_id: str,
        payment_method: str,
        hold_speed_multiplier: int = 1,
        lock_id: Optional[str] = None,
        booking_date: Optional[str] = None,
        time_slot: Optional[str] = None,
        duration_hours: Optional[int] = None,
        vehicle_number: Optional[str] = None,
        vehicle_category: str = "four_wheeler",
        total_amount: Optional[int] = None,
        payment_auth_id: Optional[str] = None,
        event_id: Optional[str] = None,
        event_name: Optional[str] = None,
        event_venue: Optional[str] = None,
        event_date: Optional[str] = None,
        event_time: Optional[str] = None,
        public_base_url: Optional[str] = None,
    ) -> Tuple[Dict[str, Any], Dict[str, Any]]:
        location, zone, slot = await cls._get_validated_entities(
            session,
            location_id=location_id,
            zone_id=zone_id,
            slot_id=slot_id,
            user_role=user_role,
        )

        now_ms = cls._now_ms()
        if (
            slot.status == "held"
            and slot.held_until_ms is not None
            and slot.held_until_ms <= now_ms
        ):
            slot.status = "available"
            slot.held_until_ms = None
            slot.locked_by_user_id = None
            slot.active_lock_id = None
            await redis_layer.force_clear_lock(location_id, zone_id, slot_id)

        if slot.status in ("blocked", "taken"):
            raise HTTPException(
                status_code=409, detail=f"Slot {slot_id} is currently {slot.status}"
            )
        if (
            slot.status == "held"
            and slot.locked_by_user_id
            and slot.locked_by_user_id != holder_id
        ):
            raise HTTPException(
                status_code=409,
                detail=f"Slot {slot_id} is temporarily locked by another driver",
            )
        if lock_id and slot.active_lock_id and slot.active_lock_id != lock_id:
            raise HTTPException(status_code=409, detail="Lock ID mismatch for slot")

        ttl_seconds = (
            FAST_HOLD_DURATION_SECONDS
            if hold_speed_multiplier == 30
            else HOLD_DURATION_SECONDS
        )
        acquired, lock_rec = await redis_layer.acquire_lock(
            location_id=location_id,
            zone_id=zone_id,
            slot_id=slot_id,
            holder_id=holder_id,
            lock_type="hold",
            ttl_seconds=ttl_seconds,
            lock_id=lock_id or slot.active_lock_id,
        )
        if not acquired:
            raise HTTPException(
                status_code=409,
                detail=f"Slot {slot_id} is temporarily locked by another driver",
            )

        was_available = slot.status == "available"
        slot.status = "held"
        slot.held_until_ms = lock_rec["expiresAt"]
        slot.locked_by_user_id = holder_id
        slot.active_lock_id = lock_rec["lockId"]
        slot.version += 1

        rate = slot.price_per_hour or location.price_per_hour
        duration = duration_hours or location.min_hours
        computed_total = total_amount if total_amount is not None else rate * duration
        min_prepaid = computed_total
        booking_id = f"PV-{uuid.uuid4().hex[:6].upper()}"
        booking_code = f"BMS-PV-{booking_id.replace('PV-', '')}"
        norm_vehicle = (vehicle_number or "WB-02-AK-9142").strip().upper()
        if public_base_url:
            qr_payload = f"{public_base_url.rstrip('/')}/pass/{booking_id}"
        else:
            from ..qr_service import build_pass_url

            qr_payload = build_pass_url(booking_id)

        if payment_auth_id:
            auth_row = await session.get(PaymentAuthorisationModel, payment_auth_id)
            if not auth_row or auth_row.user_id != holder_id:
                raise HTTPException(
                    status_code=400, detail="Invalid payment authorisation reference."
                )
            if auth_row.status != "authorized":
                raise HTTPException(
                    status_code=409,
                    detail="Payment authorisation has already been captured or invalidated.",
                )
            if auth_row.payment_method != payment_method:
                raise HTTPException(
                    status_code=400,
                    detail="Payment method mismatch against authorised transaction.",
                )
            auth_row.status = "captured"
            auth_row.booking_id = booking_id

        if payment_method == "wallet" and computed_total > 0:
            user_row = await session.get(UserModel, holder_id)
            if user_row:
                if user_row.wallet_balance < computed_total:
                    raise HTTPException(
                        status_code=402,
                        detail=f"Insufficient wallet balance (₹{user_row.wallet_balance} available, ₹{computed_total} required).",
                    )
                user_row.wallet_balance -= computed_total
                session.add(
                    WalletTransactionModel(
                        id=f"txn-{uuid.uuid4().hex[:8]}",
                        user_id=holder_id,
                        title=f"Advance Ticket • {location.name}",
                        subtitle=f"Bay {slot_id} ({booking_code}) prepaid",
                        amount=computed_total,
                        txn_type="debit",
                        timestamp_label="Just now",
                        created_at_ms=now_ms,
                    )
                )

        booking_row = BookingModel(
            id=booking_id,
            holder_id=holder_id,
            lock_id=lock_rec["lockId"],
            location_id=location.id,
            location_name=location.name,
            zone_id=zone.id,
            zone_label=zone.label,
            slot_id=slot_id,
            rate_per_hour=rate,
            min_prepaid_amount=min_prepaid,
            payment_method=payment_method,
            booking_code=booking_code,
            booking_date=booking_date or "Today, 28 Nov",
            time_slot=time_slot or f"06:00 PM – {duration} hrs",
            event_id=event_id,
            event_name=event_name,
            event_venue=event_venue,
            event_date=event_date,
            event_time=event_time,
            duration_hours=duration,
            vehicle_number=norm_vehicle,
            vehicle_category=vehicle_category,
            total_amount=computed_total,
            qr_payload=qr_payload,
            payment_auth_id=payment_auth_id,
            phase="holding",
            created_at_ms=now_ms,
            hold_expires_at_ms=lock_rec["expiresAt"],
        )
        session.add(booking_row)
        await cls._recompute_location_counts(session, location)
        await session.commit()
        await session.refresh(booking_row)

        await redis_layer.update_slot_status_cache(
            location_id,
            zone_id,
            slot_id,
            "held",
            available_delta=-1 if was_available else 0,
        )
        return booking_row.to_dict(), lock_rec

    @classmethod
    async def mark_arrived(
        cls, session: AsyncSession, *, booking_id: str, holder_id: str
    ) -> Dict[str, Any]:
        booking = await session.get(BookingModel, booking_id)
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")
        if booking.holder_id != holder_id:
            raise HTTPException(status_code=403, detail="Not your booking")
        if booking.phase == "expired":
            raise HTTPException(status_code=409, detail="Hold has already expired")

        now_ms = cls._now_ms()
        if booking.phase == "holding" and booking.hold_expires_at_ms <= now_ms:
            await cls.expire_booking_hold(session, booking_id=booking_id, holder_id=holder_id)
            raise HTTPException(status_code=409, detail="Hold has already expired")

        location, _, slot = await cls._get_validated_entities(
            session,
            location_id=booking.location_id,
            zone_id=booking.zone_id,
            slot_id=booking.slot_id,
        )
        await redis_layer.force_clear_lock(
            booking.location_id, booking.zone_id, booking.slot_id
        )

        was_available = slot.status == "available"
        slot.status = "taken"
        slot.held_until_ms = None
        slot.active_lock_id = None
        slot.version += 1

        booking.phase = "active"
        booking.arrived_at_ms = now_ms

        await cls._recompute_location_counts(session, location)
        await session.commit()
        await session.refresh(booking)

        await redis_layer.update_slot_status_cache(
            booking.location_id,
            booking.zone_id,
            booking.slot_id,
            "taken",
            available_delta=-1 if was_available else 0,
        )
        return booking.to_dict()

    @classmethod
    async def expire_booking_hold(
        cls, session: AsyncSession, *, booking_id: str, holder_id: str
    ) -> Dict[str, Any]:
        booking = await session.get(BookingModel, booking_id)
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")
        if booking.holder_id != holder_id:
            raise HTTPException(status_code=403, detail="Not your booking")

        location, _, slot = await cls._get_validated_entities(
            session,
            location_id=booking.location_id,
            zone_id=booking.zone_id,
            slot_id=booking.slot_id,
        )
        await redis_layer.force_clear_lock(
            booking.location_id, booking.zone_id, booking.slot_id
        )

        was_held = slot.status == "held"
        if was_held:
            slot.status = "available"
        slot.held_until_ms = None
        slot.locked_by_user_id = None
        slot.active_lock_id = None
        slot.version += 1

        booking.phase = "expired"
        await cls._recompute_location_counts(session, location)
        await session.commit()
        await session.refresh(booking)

        if was_held:
            await redis_layer.update_slot_status_cache(
                booking.location_id,
                booking.zone_id,
                booking.slot_id,
                "available",
                available_delta=1,
            )
        return booking.to_dict()

    @classmethod
    async def complete_session(
        cls,
        session: AsyncSession,
        *,
        booking_id: str,
        holder_id: str,
        extra_demo_minutes: int = 0,
    ) -> Dict[str, Any]:
        booking = await session.get(BookingModel, booking_id)
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")
        if booking.holder_id != holder_id:
            raise HTTPException(status_code=403, detail="Not your booking")

        now_ms = cls._now_ms()
        arrived_at = booking.arrived_at_ms or now_ms
        elapsed_min = max(0, (now_ms - arrived_at) // 60000) + max(0, extra_demo_minutes)
        extra_over_1hr = max(0, elapsed_min - 60)
        extra_cost = round((extra_over_1hr / 60.0) * booking.rate_per_hour)
        total_paid = booking.min_prepaid_amount + extra_cost

        location, _, slot = await cls._get_validated_entities(
            session,
            location_id=booking.location_id,
            zone_id=booking.zone_id,
            slot_id=booking.slot_id,
        )
        await redis_layer.force_clear_lock(
            booking.location_id, booking.zone_id, booking.slot_id
        )

        was_unavailable = slot.status != "available"
        slot.status = "available"
        slot.held_until_ms = None
        slot.locked_by_user_id = None
        slot.active_lock_id = None
        slot.version += 1

        booking.phase = "completed"
        booking.exited_at_ms = now_ms
        booking.final_extra_charged = extra_cost

        exit_debit = extra_cost if booking.payment_method == "wallet" else total_paid
        user_row = await session.get(UserModel, holder_id)
        if user_row and exit_debit > 0:
            user_row.wallet_balance = max(0, user_row.wallet_balance - exit_debit)
            session.add(
                WalletTransactionModel(
                    id=f"txn-{uuid.uuid4().hex[:8]}",
                    user_id=holder_id,
                    title=booking.location_name,
                    subtitle=(
                        f"Slot {booking.slot_id} • Overtime exit charge"
                        if booking.payment_method == "wallet"
                        else f"Slot {booking.slot_id} • ₹{booking.min_prepaid_amount} min + ₹{extra_cost} extra"
                    ),
                    amount=exit_debit,
                    txn_type="debit",
                    timestamp_label="Just now",
                    created_at_ms=now_ms,
                )
            )

        await cls._recompute_location_counts(session, location)
        await session.commit()
        await session.refresh(booking)

        if was_unavailable:
            await redis_layer.update_slot_status_cache(
                booking.location_id,
                booking.zone_id,
                booking.slot_id,
                "available",
                available_delta=1,
            )
        return booking.to_dict()

    @classmethod
    async def cancel_advance_booking(
        cls,
        session: AsyncSession,
        *,
        booking_id: str,
        holder_id: str,
        reason: str = "Driver cancelled advance booking",
    ) -> Dict[str, Any]:
        booking = await session.get(BookingModel, booking_id)
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")
        if booking.holder_id != holder_id:
            raise HTTPException(status_code=403, detail="Not your booking")
        if booking.phase in ("completed", "cancelled", "expired"):
            raise HTTPException(status_code=400, detail=f"Booking is already {booking.phase}")

        now_ms = cls._now_ms()
        # 25% cancellation fee, 75% refund to wallet
        prepaid = booking.total_amount or booking.min_prepaid_amount or 0
        cancellation_fee = round(prepaid * 0.25)
        refund_amount = max(0, prepaid - cancellation_fee)

        location, _, slot = await cls._get_validated_entities(
            session,
            location_id=booking.location_id,
            zone_id=booking.zone_id,
            slot_id=booking.slot_id,
        )
        await redis_layer.force_clear_lock(
            booking.location_id, booking.zone_id, booking.slot_id
        )

        was_unavailable = slot.status != "available"
        slot.status = "available"
        slot.held_until_ms = None
        slot.locked_by_user_id = None
        slot.active_lock_id = None
        slot.version += 1

        booking.phase = "cancelled"
        booking.exited_at_ms = now_ms

        user_row = await session.get(UserModel, holder_id)
        if user_row and refund_amount > 0:
            user_row.wallet_balance += refund_amount
            session.add(
                WalletTransactionModel(
                    id=f"txn-{uuid.uuid4().hex[:8]}",
                    user_id=holder_id,
                    title=f"Cancellation Refund • {booking.location_name}",
                    subtitle=f"Bay {booking.slot_id} • 25% fee (₹{cancellation_fee}) deducted",
                    amount=refund_amount,
                    txn_type="credit",
                    timestamp_label="Just now",
                    created_at_ms=now_ms,
                )
            )

        await cls._recompute_location_counts(session, location)
        await session.commit()
        await session.refresh(booking)

        if was_unavailable:
            await redis_layer.update_slot_status_cache(
                booking.location_id,
                booking.zone_id,
                booking.slot_id,
                "available",
                available_delta=1,
            )
        return {
            "booking": booking.to_dict(),
            "cancellationFee": cancellation_fee,
            "refundAmount": refund_amount,
        }

    @classmethod
    async def reap_expired_locks(cls, session: AsyncSession) -> List[Dict[str, Any]]:
        """
        Expire all DB slots & bookings whose temporary checkout lock or 15-min arrival
        hold has passed, release Redis locks, and return events for WebSocket broadcast.
        """
        now_ms = cls._now_ms()
        expired_slots = (
            await session.scalars(
                select(ParkingSlotModel).where(
                    ParkingSlotModel.status == "held",
                    ParkingSlotModel.held_until_ms.is_not(None),
                    ParkingSlotModel.held_until_ms <= now_ms,
                )
            )
        ).all()

        if not expired_slots:
            return []

        events: List[Dict[str, Any]] = []
        affected_location_ids: set[str] = set()

        for slot in expired_slots:
            lock_id = slot.active_lock_id
            holder_id = slot.locked_by_user_id
            slot.status = "available"
            slot.held_until_ms = None
            slot.locked_by_user_id = None
            slot.active_lock_id = None
            slot.version += 1
            affected_location_ids.add(slot.location_id)

            await redis_layer.force_clear_lock(slot.location_id, slot.zone_id, slot.id)
            await redis_layer.update_slot_status_cache(
                slot.location_id, slot.zone_id, slot.id, "available", available_delta=1
            )

            if lock_id:
                holding_bookings = (
                    await session.scalars(
                        select(BookingModel).where(
                            BookingModel.lock_id == lock_id,
                            BookingModel.phase == "holding",
                        )
                    )
                ).all()
                for b in holding_bookings:
                    b.phase = "expired"

            events.append(
                {
                    "lockId": lock_id,
                    "holderId": holder_id,
                    "locationId": slot.location_id,
                    "zoneId": slot.zone_id,
                    "slotId": slot.id,
                    "status": "available",
                }
            )

        for loc_id in affected_location_ids:
            loc = await session.get(ParkingLocationModel, loc_id)
            if loc:
                await cls._recompute_location_counts(session, loc)

        await session.commit()
        return events
