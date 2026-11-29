from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

UserRole = Literal[
    "driver",
    "organizer",
    "mall",
    "government",
    "super_admin",
    "operations_manager",
    "finance_manager",
    "property_owner",
    "parking_attendant",
    "autocare_provider",
    "customer",
]
LocationCategory = Literal["mall", "event", "govt", "PRIVATE_PROPERTY"]
SlotStatus = Literal["available", "held", "taken", "blocked"]
SlotSize = Literal["standard", "compact", "ev", "accessible"]
BookingPhase = Literal["payment", "holding", "expired", "active", "completed"]


class LoginRequest(BaseModel):
    role: UserRole
    identifier: str = Field(..., min_length=2)
    secret: str = Field(..., min_length=4)
    use_otp: bool = True
    full_name: Optional[str] = None
    face_image_b64: Optional[str] = None


class RegisterRequest(BaseModel):
    role: UserRole
    identifier: str = Field(..., min_length=2)
    secret: str = Field(..., min_length=4)
    full_name: str = Field(..., min_length=2)
    face_image_b64: Optional[str] = None


class ForgotRequest(BaseModel):
    role: UserRole
    identifier: str = Field(..., min_length=2)


class FaceAuthRequest(BaseModel):
    role: UserRole
    identifier: str = Field(..., min_length=2)
    face_image_b64: str = Field(..., min_length=20)
    full_name: Optional[str] = None


class FaceCheckRequest(BaseModel):
    face_image_b64: str = Field(..., min_length=20)


class UserProfile(BaseModel):
    id: str
    role: UserRole
    identifier: str
    full_name: str
    face_enrolled: bool = False


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserProfile
    cv_verification: Optional[dict] = None


class AcquireLockRequest(BaseModel):
    location_id: str
    zone_id: str
    slot_id: str
    ttl_seconds: int = Field(default=120, ge=1, le=900)


class SlotLockResponse(BaseModel):
    lock_id: str
    location_id: str
    zone_id: str
    slot_id: str
    holder_id: str
    lock_type: Literal["checkout", "hold"]
    acquired_at: int
    expires_at: int
    ttl_seconds: int


class CreateBookingRequest(BaseModel):
    location_id: str
    zone_id: str
    slot_id: str
    payment_method: Literal["upi", "card", "wallet"] = "upi"
    hold_speed_multiplier: Literal[1, 30] = 1
    lock_id: Optional[str] = None
    booking_date: Optional[str] = None
    time_slot: Optional[str] = None
    duration_hours: Optional[int] = Field(default=None, ge=1, le=24)
    vehicle_number: Optional[str] = None
    vehicle_category: Literal["two_wheeler", "four_wheeler"] = "four_wheeler"
    total_amount: Optional[int] = Field(default=None, ge=0, le=500000)
    payment_auth_id: Optional[str] = None
    event_id: Optional[str] = None
    event_name: Optional[str] = None
    event_venue: Optional[str] = None
    event_date: Optional[str] = None
    event_time: Optional[str] = None


class AuthorisePaymentRequest(BaseModel):
    location_id: str
    zone_id: str
    slot_id: str
    payment_method: Literal["upi", "card", "wallet"]
    amount: int = Field(..., ge=0, le=500000)
    upi_id: Optional[str] = None
    upi_pin: Optional[str] = None
    card_last4: Optional[str] = "4821"
    card_cvv: Optional[str] = None
    card_otp: Optional[str] = None
    wallet_confirm: bool = False


class CreateOrganizerEventRequest(BaseModel):
    name: str = Field(..., min_length=2)
    date: str
    time: str
    location_name: str = Field(..., min_length=2)
    price_per_hour: int = Field(..., ge=10, le=2000)


class SaveCapturedZoneRequest(BaseModel):
    zone: dict


class ToggleSlotBlockRequest(BaseModel):
    location_id: str
    zone_id: str
    slot_id: str


class AddMallCameraRequest(BaseModel):
    name: str = Field(..., min_length=2)
    zone_label: str
    rtsp_url: str
    status: Literal["online", "syncing", "offline"] = "online"
    total_bays: int = Field(default=12, ge=1, le=500)


class UpdateMallPricingRequest(BaseModel):
    location_id: str
    price_per_hour: int = Field(..., ge=10, le=2000)
    peak_multiplier: float = Field(default=1.0, ge=0.5, le=5.0)


class PublishGovtZoneRequest(BaseModel):
    name: str = Field(..., min_length=2)
    neighborhood: str
    capacity: int = Field(..., ge=2, le=200)
    price_per_hour: int = Field(..., ge=0, le=500)
    open_hours: str
    coordinates: dict


class WalletTopUpRequest(BaseModel):
    amount: int = Field(..., ge=10, le=50000)


class VisionAnalyzeRequest(BaseModel):
    image_b64: Optional[str] = None
    location_id: Optional[str] = None
    zone_id: Optional[str] = None
    rows: int = Field(default=2, ge=1, le=8)
    cols: int = Field(default=4, ge=1, le=12)
    apply_to_zone: bool = False
