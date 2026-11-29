from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

from sqlalchemy import (
    Boolean,
    Float,
    ForeignKey,
    Integer,
    BigInteger,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class UserModel(Base):
    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("role", "identifier", name="uq_user_role_ident"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    role: Mapped[str] = mapped_column(String(24), index=True)
    identifier: Mapped[str] = mapped_column(String(160), index=True)
    full_name: Mapped[str] = mapped_column(String(160))
    secret_hash: Mapped[str] = mapped_column(String(128))
    face_descriptor_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    custom_face_enrolled: Mapped[bool] = mapped_column(Boolean, default=False)
    wallet_balance: Mapped[int] = mapped_column(Integer, default=840)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)


class WalletTransactionModel(Base):
    __tablename__ = "wallet_transactions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    subtitle: Mapped[str] = mapped_column(String(240))
    amount: Mapped[int] = mapped_column(Integer)
    txn_type: Mapped[str] = mapped_column(String(16))  # credit | debit
    timestamp_label: Mapped[str] = mapped_column(String(80))
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)


class PaymentAuthorisationModel(Base):
    __tablename__ = "payment_authorisations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    location_id: Mapped[str] = mapped_column(String(80), index=True)
    zone_id: Mapped[str] = mapped_column(String(80))
    slot_id: Mapped[str] = mapped_column(String(32))
    payment_method: Mapped[str] = mapped_column(String(16))  # upi | card | wallet
    amount: Mapped[int] = mapped_column(Integer)
    masked_instrument: Mapped[str] = mapped_column(String(120))
    auth_code: Mapped[str] = mapped_column(String(32))
    status: Mapped[str] = mapped_column(String(24), default="authorized", index=True)
    booking_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "paymentAuthId": self.id,
            "userId": self.user_id,
            "locationId": self.location_id,
            "zoneId": self.zone_id,
            "slotId": self.slot_id,
            "paymentMethod": self.payment_method,
            "amount": self.amount,
            "maskedInstrument": self.masked_instrument,
            "authCode": self.auth_code,
            "status": self.status,
            "bookingId": self.booking_id,
            "authorizedAt": self.created_at_ms,
        }


class ParkingLocationModel(Base):
    __tablename__ = "parking_locations"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    subtitle: Mapped[str] = mapped_column(String(240))
    category: Mapped[str] = mapped_column(String(24), index=True)  # mall | event | govt
    neighborhood: Mapped[str] = mapped_column(String(160))
    address: Mapped[str] = mapped_column(String(300))
    distance_km: Mapped[float] = mapped_column(Float, default=1.5)
    walk_minutes: Mapped[int] = mapped_column(Integer, default=3)
    walk_destination: Mapped[str] = mapped_column(String(200))
    price_per_hour: Mapped[int] = mapped_column(Integer)
    min_hours: Mapped[int] = mapped_column(Integer, default=1)
    peak_multiplier: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    rating: Mapped[float] = mapped_column(Float, default=4.5)
    total_spots: Mapped[int] = mapped_column(Integer, default=0)
    available_spots: Mapped[int] = mapped_column(Integer, default=0)
    visible_to: Mapped[str] = mapped_column(String(24), default="all", index=True)  # all | drivers_only
    coord_x: Mapped[float] = mapped_column(Float, default=50.0)
    coord_y: Mapped[float] = mapped_column(Float, default=50.0)
    open_hours: Mapped[str] = mapped_column(String(80))
    event_date: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    features_json: Mapped[str] = mapped_column(Text, default="[]")
    image_gradient: Mapped[str] = mapped_column(String(160), default="from-slate-800 to-slate-900")
    owner_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    zones: Mapped[List["ParkingZoneModel"]] = relationship(
        back_populates="location",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    def to_dict(self) -> Dict[str, Any]:
        zones_list = [z.to_dict() for z in self.zones]
        total = sum(len(z["slots"]) for z in zones_list)
        available = sum(
            1 for z in zones_list for s in z["slots"] if s["status"] == "available"
        )
        data: Dict[str, Any] = {
            "id": self.id,
            "name": self.name,
            "subtitle": self.subtitle,
            "category": self.category,
            "neighborhood": self.neighborhood,
            "address": self.address,
            "distanceKm": self.distance_km,
            "walkMinutes": self.walk_minutes,
            "walkDestination": self.walk_destination,
            "pricePerHour": self.price_per_hour,
            "minHours": self.min_hours,
            "rating": self.rating,
            "totalSpots": total,
            "availableSpots": available,
            "visibleTo": self.visible_to,
            "coordinates": {"x": self.coord_x, "y": self.coord_y},
            "openHours": self.open_hours,
            "features": json.loads(self.features_json or "[]"),
            "imageGradient": self.image_gradient,
            "zones": zones_list,
        }
        if self.peak_multiplier is not None:
            data["peakMultiplier"] = self.peak_multiplier
        if self.event_date is not None:
            data["eventDate"] = self.event_date
        return data


class ParkingZoneModel(Base):
    __tablename__ = "parking_zones"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    location_id: Mapped[str] = mapped_column(
        String(80), ForeignKey("parking_locations.id", ondelete="CASCADE"), index=True
    )
    label: Mapped[str] = mapped_column(String(200))
    short_label: Mapped[str] = mapped_column(String(40))
    rows: Mapped[int] = mapped_column(Integer)
    cols: Mapped[int] = mapped_column(Integer)
    aisle_after_rows_json: Mapped[str] = mapped_column(Text, default="[1]")
    entry_label: Mapped[str] = mapped_column(String(120))
    exit_label: Mapped[str] = mapped_column(String(120))

    location: Mapped["ParkingLocationModel"] = relationship(back_populates="zones")
    slots: Mapped[List["ParkingSlotModel"]] = relationship(
        back_populates="zone",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="(ParkingSlotModel.row_idx, ParkingSlotModel.col_idx)",
    )

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "shortLabel": self.short_label,
            "rows": self.rows,
            "cols": self.cols,
            "aisleAfterRows": json.loads(self.aisle_after_rows_json or "[]"),
            "entryLabel": self.entry_label,
            "exitLabel": self.exit_label,
            "slots": [s.to_dict() for s in self.slots],
        }


class ParkingSlotModel(Base):
    __tablename__ = "parking_slots"

    # Composite natural key: location_id + zone_id + id
    pk_id: Mapped[str] = mapped_column(String(180), primary_key=True)
    id: Mapped[str] = mapped_column(String(32), index=True)
    zone_id: Mapped[str] = mapped_column(
        String(80), ForeignKey("parking_zones.id", ondelete="CASCADE"), index=True
    )
    location_id: Mapped[str] = mapped_column(String(80), index=True)
    row_idx: Mapped[int] = mapped_column(Integer)
    col_idx: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(24), default="available", index=True)
    size: Mapped[str] = mapped_column(String(24), default="standard")
    price_per_hour: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    held_until_ms: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    locked_by_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    active_lock_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=1)

    zone: Mapped["ParkingZoneModel"] = relationship(back_populates="slots")

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "id": self.id,
            "zoneId": self.zone_id,
            "row": self.row_idx,
            "col": self.col_idx,
            "status": self.status,
            "size": self.size,
        }
        if self.price_per_hour is not None:
            out["pricePerHour"] = self.price_per_hour
        if self.held_until_ms is not None:
            out["heldUntil"] = self.held_until_ms
        if self.active_lock_id is not None:
            out["lockId"] = self.active_lock_id
        return out


class BookingModel(Base):
    __tablename__ = "bookings"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    holder_id: Mapped[str] = mapped_column(String(64), index=True)
    lock_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    location_id: Mapped[str] = mapped_column(String(80), index=True)
    location_name: Mapped[str] = mapped_column(String(200))
    zone_id: Mapped[str] = mapped_column(String(80), index=True)
    zone_label: Mapped[str] = mapped_column(String(200))
    slot_id: Mapped[str] = mapped_column(String(32), index=True)
    rate_per_hour: Mapped[int] = mapped_column(Integer)
    min_prepaid_amount: Mapped[int] = mapped_column(Integer)
    payment_method: Mapped[str] = mapped_column(String(16), default="upi")
    booking_code: Mapped[Optional[str]] = mapped_column(String(48), nullable=True, index=True)
    booking_date: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    time_slot: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    event_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    event_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    event_venue: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    event_date: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    event_time: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    duration_hours: Mapped[int] = mapped_column(Integer, default=1)
    vehicle_number: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    vehicle_category: Mapped[str] = mapped_column(String(24), default="four_wheeler")
    total_amount: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    qr_payload: Mapped[Optional[str]] = mapped_column(String(240), nullable=True, index=True)
    payment_auth_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    phase: Mapped[str] = mapped_column(String(24), index=True)  # payment|holding|expired|active|completed
    created_at_ms: Mapped[int] = mapped_column(BigInteger)
    hold_expires_at_ms: Mapped[int] = mapped_column(BigInteger, index=True)
    arrived_at_ms: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    exited_at_ms: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    final_extra_charged: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "id": self.id,
            "holderId": self.holder_id,
            "lockId": self.lock_id,
            "locationId": self.location_id,
            "locationName": self.location_name,
            "zoneId": self.zone_id,
            "zoneLabel": self.zone_label,
            "slotId": self.slot_id,
            "ratePerHour": self.rate_per_hour,
            "minPrepaidAmount": self.min_prepaid_amount,
            "paymentMethod": self.payment_method,
            "bookingCode": self.booking_code,
            "bookingDate": self.booking_date,
            "timeSlot": self.time_slot,
            "eventId": self.event_id,
            "eventName": self.event_name,
            "eventVenue": self.event_venue,
            "eventDate": self.event_date,
            "eventTime": self.event_time,
            "durationHours": self.duration_hours,
            "vehicleNumber": self.vehicle_number,
            "vehicleCategory": self.vehicle_category,
            "totalAmount": self.total_amount if self.total_amount is not None else self.min_prepaid_amount,
            "qrPayload": self.qr_payload,
            "paymentAuthId": self.payment_auth_id,
            "phase": self.phase,
            "createdAt": self.created_at_ms,
            "holdExpiresAt": self.hold_expires_at_ms,
        }
        if self.arrived_at_ms is not None:
            out["arrivedAt"] = self.arrived_at_ms
        if self.exited_at_ms is not None:
            out["exitedAt"] = self.exited_at_ms
        if self.final_extra_charged is not None:
            out["finalExtraCharged"] = self.final_extra_charged
        return out


class OrganizerEventModel(Base):
    __tablename__ = "organizer_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    name: Mapped[str] = mapped_column(String(200))
    date_label: Mapped[str] = mapped_column(String(80))
    time_label: Mapped[str] = mapped_column(String(80))
    location_name: Mapped[str] = mapped_column(String(200))
    location_id: Mapped[str] = mapped_column(String(80), index=True)
    price_per_hour: Mapped[int] = mapped_column(Integer)
    spots_created: Mapped[int] = mapped_column(Integer, default=24)
    booked_count: Mapped[int] = mapped_column(Integer, default=0)
    earnings_today: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(24), default="upcoming")

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "date": self.date_label,
            "time": self.time_label,
            "locationName": self.location_name,
            "locationId": self.location_id,
            "pricePerHour": self.price_per_hour,
            "spotsCreated": self.spots_created,
            "bookedCount": self.booked_count,
            "earningsToday": self.earnings_today,
            "status": self.status,
        }


class MallCameraModel(Base):
    __tablename__ = "mall_cameras"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    location_id: Mapped[str] = mapped_column(String(80), default="quest-mall")
    name: Mapped[str] = mapped_column(String(160))
    zone_label: Mapped[str] = mapped_column(String(200))
    rtsp_url: Mapped[str] = mapped_column(String(300))
    status: Mapped[str] = mapped_column(String(24), default="online")
    detected_cars: Mapped[int] = mapped_column(Integer, default=0)
    total_bays: Mapped[int] = mapped_column(Integer, default=12)
    last_ping: Mapped[str] = mapped_column(String(64), default="Just now")

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "locationId": self.location_id,
            "name": self.name,
            "zoneLabel": self.zone_label,
            "rtspUrl": self.rtsp_url,
            "status": self.status,
            "detectedCars": self.detected_cars,
            "totalBays": self.total_bays,
            "lastPing": self.last_ping,
        }


class TrafficSignalCamModel(Base):
    __tablename__ = "traffic_signal_cams"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    junction: Mapped[str] = mapped_column(String(200))
    corridor: Mapped[str] = mapped_column(String(160))
    rtsp_ref: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(24), default="online")
    curb_candidate_label: Mapped[str] = mapped_column(String(200))
    estimated_curb_capacity: Mapped[int] = mapped_column(Integer, default=14)
    coord_x: Mapped[float] = mapped_column(Float, default=50.0)
    coord_y: Mapped[float] = mapped_column(Float, default=50.0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "junction": self.junction,
            "corridor": self.corridor,
            "rtspRef": self.rtsp_ref,
            "status": self.status,
            "curbCandidateLabel": self.curb_candidate_label,
            "estimatedCurbCapacity": self.estimated_curb_capacity,
            "coordinates": {"x": self.coord_x, "y": self.coord_y},
        }
