from __future__ import annotations

import asyncio
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException

from .seed_data import (
    INITIAL_MALL_CAMERAS,
    INITIAL_ORGANIZER_EVENTS,
    INITIAL_TRAFFIC_CAMS,
    build_initial_locations,
    recompute_availability,
)

DEFAULT_HOLD_SECONDS = 15 * 60


class ParkViewStateManager:
    """
    Concurrency-safe in-memory state manager for locations, temporary slot locks,
    bookings, and role-scoped operations.
    """

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self.locations: List[Dict[str, Any]] = build_initial_locations()
        self.organizer_events: List[Dict[str, Any]] = [dict(e) for e in INITIAL_ORGANIZER_EVENTS]
        self.mall_cameras: List[Dict[str, Any]] = [dict(c) for c in INITIAL_MALL_CAMERAS]
        self.traffic_cams: List[Dict[str, Any]] = [dict(t) for t in INITIAL_TRAFFIC_CAMS]
        # Keyed by (location_id, zone_id, slot_id)
        self.slot_locks: Dict[Tuple[str, str, str], Dict[str, Any]] = {}
        self.bookings: Dict[str, Dict[str, Any]] = {}
        self.booking_history: List[Dict[str, Any]] = []
        self.wallets: Dict[str, Dict[str, Any]] = {}

    @staticmethod
    def _now_ms() -> int:
        return int(time.time() * 1000)

    def _find_slot(
        self, location_id: str, zone_id: str, slot_id: str
    ) -> Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Any]]:
        loc = next((l for l in self.locations if l["id"] == location_id), None)
        if not loc:
            raise HTTPException(status_code=404, detail=f"Location '{location_id}' not found")
        zone = next((z for z in loc["zones"] if z["id"] == zone_id), None)
        if not zone:
            raise HTTPException(status_code=404, detail=f"Zone '{zone_id}' not found")
        slot = next((s for s in zone["slots"] if s["id"] == slot_id), None)
        if not slot:
            raise HTTPException(status_code=404, detail=f"Slot '{slot_id}' not found")
        return loc, zone, slot

    def get_locations_for_role(self, role: Optional[str]) -> List[Dict[str, Any]]:
        # Enforce visibility rule: govt zones are visible to drivers (or public driver view),
        # hidden from organizer/mall portals
        if role in ("organizer", "mall"):
            return [l for l in self.locations if l.get("visibleTo") != "drivers_only"]
        return self.locations

    def get_active_locks_list(self) -> List[Dict[str, Any]]:
        now = self._now_ms()
        return [lk for lk in self.slot_locks.values() if lk["expiresAt"] > now]

    async def acquire_temporary_lock(
        self,
        *,
        location_id: str,
        zone_id: str,
        slot_id: str,
        holder_id: str,
        ttl_seconds: int = 120,
        lock_type: str = "checkout",
    ) -> Dict[str, Any]:
        async with self._lock:
            now = self._now_ms()
            loc, zone, slot = self._find_slot(location_id, zone_id, slot_id)
            key = (location_id, zone_id, slot_id)
            existing = self.slot_locks.get(key)

            # Clear expired lock if present
            if existing and existing["expiresAt"] <= now:
                del self.slot_locks[key]
                if slot["status"] == "held":
                    slot["status"] = "available"
                    slot.pop("heldUntil", None)
                existing = None

            if existing:
                if existing["holderId"] != holder_id:
                    raise HTTPException(
                        status_code=409,
                        detail=f"Slot {slot_id} is temporarily locked by another driver",
                    )
                # Refresh existing lock for same holder
                expires_at = now + ttl_seconds * 1000
                existing["expiresAt"] = expires_at
                existing["lockType"] = lock_type
                slot["status"] = "held"
                slot["heldUntil"] = expires_at
                recompute_availability(loc)
                return dict(existing)

            if slot["status"] != "available":
                raise HTTPException(
                    status_code=409,
                    detail=f"Slot {slot_id} is currently {slot['status']}",
                )

            expires_at = now + ttl_seconds * 1000
            lock_rec = {
                "lockId": f"LCK-{uuid.uuid4().hex[:8].upper()}",
                "locationId": location_id,
                "zoneId": zone_id,
                "slotId": slot_id,
                "holderId": holder_id,
                "lockType": lock_type,
                "acquiredAt": now,
                "expiresAt": expires_at,
                "ttlSeconds": ttl_seconds,
            }
            self.slot_locks[key] = lock_rec
            slot["status"] = "held"
            slot["heldUntil"] = expires_at
            recompute_availability(loc)
            return dict(lock_rec)

    async def release_temporary_lock(
        self, lock_id: str, holder_id: str
    ) -> Optional[Dict[str, Any]]:
        async with self._lock:
            target_key = None
            target_lock = None
            for k, lk in self.slot_locks.items():
                if lk["lockId"] == lock_id:
                    target_key = k
                    target_lock = lk
                    break
            if not target_lock or target_key is None:
                return None
            if target_lock["holderId"] != holder_id:
                raise HTTPException(status_code=403, detail="Cannot release another user's lock")

            del self.slot_locks[target_key]
            loc, _, slot = self._find_slot(*target_key)
            if slot["status"] == "held":
                slot["status"] = "available"
                slot.pop("heldUntil", None)
                recompute_availability(loc)
            return dict(target_lock)

    async def create_and_confirm_booking(
        self,
        *,
        holder_id: str,
        location_id: str,
        zone_id: str,
        slot_id: str,
        payment_method: str,
        hold_speed_multiplier: int = 1,
        lock_id: Optional[str] = None,
    ) -> Tuple[Dict[str, Any], Dict[str, Any]]:
        async with self._lock:
            now = self._now_ms()
            loc, zone, slot = self._find_slot(location_id, zone_id, slot_id)
            key = (location_id, zone_id, slot_id)
            existing = self.slot_locks.get(key)

            if existing and existing["expiresAt"] <= now:
                del self.slot_locks[key]
                if slot["status"] == "held":
                    slot["status"] = "available"
                    slot.pop("heldUntil", None)
                existing = None

            if existing and existing["holderId"] != holder_id:
                raise HTTPException(
                    status_code=409,
                    detail=f"Slot {slot_id} is temporarily locked by another driver",
                )
            if not existing and slot["status"] != "available":
                raise HTTPException(
                    status_code=409,
                    detail=f"Slot {slot_id} is currently {slot['status']}",
                )
            if lock_id and existing and existing["lockId"] != lock_id:
                raise HTTPException(status_code=409, detail="Lock ID mismatch for slot")

            ttl_seconds = 30 if hold_speed_multiplier == 30 else DEFAULT_HOLD_SECONDS
            expires_at = now + ttl_seconds * 1000

            lock_rec = {
                "lockId": existing["lockId"] if existing else f"LCK-{uuid.uuid4().hex[:8].upper()}",
                "locationId": location_id,
                "zoneId": zone_id,
                "slotId": slot_id,
                "holderId": holder_id,
                "lockType": "hold",
                "acquiredAt": now,
                "expiresAt": expires_at,
                "ttlSeconds": ttl_seconds,
            }
            self.slot_locks[key] = lock_rec
            slot["status"] = "held"
            slot["heldUntil"] = expires_at
            recompute_availability(loc)

            rate = slot.get("pricePerHour") or loc["pricePerHour"]
            booking_id = f"PV-{uuid.uuid4().hex[:6].upper()}"
            booking = {
                "id": booking_id,
                "holderId": holder_id,
                "lockId": lock_rec["lockId"],
                "locationId": loc["id"],
                "locationName": loc["name"],
                "zoneId": zone["id"],
                "zoneLabel": zone["label"],
                "slotId": slot_id,
                "ratePerHour": rate,
                "minPrepaidAmount": rate * loc["minHours"],
                "paymentMethod": payment_method,
                "phase": "holding",
                "createdAt": now,
                "holdExpiresAt": expires_at,
            }
            self.bookings[booking_id] = booking
            return dict(booking), dict(lock_rec)

    async def mark_arrived(self, booking_id: str, holder_id: str) -> Dict[str, Any]:
        async with self._lock:
            booking = self.bookings.get(booking_id)
            if not booking:
                raise HTTPException(status_code=404, detail="Booking not found")
            if booking["holderId"] != holder_id:
                raise HTTPException(status_code=403, detail="Not your booking")
            if booking["phase"] == "expired":
                raise HTTPException(status_code=409, detail="Hold has already expired")

            key = (booking["locationId"], booking["zoneId"], booking["slotId"])
            self.slot_locks.pop(key, None)

            loc, _, slot = self._find_slot(*key)
            slot["status"] = "taken"
            slot.pop("heldUntil", None)
            recompute_availability(loc)

            booking["phase"] = "active"
            booking["arrivedAt"] = self._now_ms()
            return dict(booking)

    async def expire_booking_hold(self, booking_id: str, holder_id: str) -> Dict[str, Any]:
        async with self._lock:
            booking = self.bookings.get(booking_id)
            if not booking:
                raise HTTPException(status_code=404, detail="Booking not found")
            if booking["holderId"] != holder_id:
                raise HTTPException(status_code=403, detail="Not your booking")

            key = (booking["locationId"], booking["zoneId"], booking["slotId"])
            self.slot_locks.pop(key, None)
            loc, _, slot = self._find_slot(*key)
            if slot["status"] == "held":
                slot["status"] = "available"
                slot.pop("heldUntil", None)
                recompute_availability(loc)

            booking["phase"] = "expired"
            return dict(booking)

    async def complete_session(
        self, booking_id: str, holder_id: str, extra_demo_minutes: int = 0
    ) -> Dict[str, Any]:
        async with self._lock:
            booking = self.bookings.get(booking_id)
            if not booking:
                raise HTTPException(status_code=404, detail="Booking not found")
            if booking["holderId"] != holder_id:
                raise HTTPException(status_code=403, detail="Not your booking")

            now = self._now_ms()
            arrived_at = booking.get("arrivedAt") or now
            elapsed_min = max(0, (now - arrived_at) // 60000) + max(0, extra_demo_minutes)
            extra_over_1hr = max(0, elapsed_min - 60)
            extra_cost = round((extra_over_1hr / 60.0) * booking["ratePerHour"])

            key = (booking["locationId"], booking["zoneId"], booking["slotId"])
            self.slot_locks.pop(key, None)
            loc, _, slot = self._find_slot(*key)
            slot["status"] = "available"
            slot.pop("heldUntil", None)
            recompute_availability(loc)

            booking["phase"] = "completed"
            booking["exitedAt"] = now
            booking["finalExtraCharged"] = extra_cost
            self.booking_history.insert(0, dict(booking))
            return dict(booking)

    async def reap_expired_locks(self) -> List[Dict[str, Any]]:
        """Release all expired temporary checkout locks and arrival holds."""
        async with self._lock:
            now = self._now_ms()
            expired_events: List[Dict[str, Any]] = []
            expired_keys = [
                k for k, lk in self.slot_locks.items() if lk["expiresAt"] <= now
            ]
            for key in expired_keys:
                lk = self.slot_locks.pop(key)
                try:
                    loc, _, slot = self._find_slot(*key)
                    if slot["status"] == "held":
                        slot["status"] = "available"
                        slot.pop("heldUntil", None)
                        recompute_availability(loc)
                except HTTPException:
                    pass

                # Mark associated holding booking as expired if applicable
                for b in self.bookings.values():
                    if b.get("lockId") == lk["lockId"] and b["phase"] == "holding":
                        b["phase"] = "expired"
                expired_events.append(lk)

            return expired_events

    async def toggle_slot_blocked(
        self, location_id: str, zone_id: str, slot_id: str
    ) -> Dict[str, Any]:
        async with self._lock:
            loc, _, slot = self._find_slot(location_id, zone_id, slot_id)
            slot["status"] = "available" if slot["status"] == "blocked" else "blocked"
            slot.pop("heldUntil", None)
            self.slot_locks.pop((location_id, zone_id, slot_id), None)
            recompute_availability(loc)
            return dict(slot)

    async def apply_vision_detections(
        self, location_id: str, zone_id: str, boxes: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        async with self._lock:
            loc, zone, _ = self._find_slot(location_id, zone_id, boxes[0]["id"]) if boxes else (None, None, None)
            if not loc or not zone:
                loc = next((l for l in self.locations if l["id"] == location_id), None)
                zone = next((z for z in loc["zones"] if z["id"] == zone_id), None) if loc else None
            if not loc or not zone:
                raise HTTPException(status_code=404, detail="Target location or zone not found")

            box_map = {b["id"]: b["status"] for b in boxes}
            for slot in zone["slots"]:
                if (location_id, zone_id, slot["id"]) in self.slot_locks:
                    continue
                if slot["status"] == "blocked":
                    continue
                detected = box_map.get(slot["id"])
                if detected == "occupied":
                    slot["status"] = "taken"
                elif detected == "free":
                    slot["status"] = "available"
            recompute_availability(loc)
            return dict(loc)


state_manager = ParkViewStateManager()
