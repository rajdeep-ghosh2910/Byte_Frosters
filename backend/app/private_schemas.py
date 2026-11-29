from __future__ import annotations

from datetime import date
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator


PropertyType = Literal[
    "Private garage",
    "Residential driveway",
    "Open plot",
    "Commercial property",
    "Apartment parking",
    "Other",
]

ApplicationStatus = Literal[
    "Submitted",
    "Under Review",
    "Inspection Scheduled",
    "Approved",
    "Rejected",
    "More Information Required",
    "Agreement Pending",
    "Active",
    "Suspended",
]


class DocumentUploadItem(BaseModel):
    doc_type: Literal["ownership_proof", "id_proof", "photo", "other"]
    file_name: str = Field(..., min_length=1)
    mime_type: str = "image/jpeg"
    content_data: str = ""


class PropertyApplyRequest(BaseModel):
    # Personal details
    full_name: str = Field(..., min_length=2)
    mobile: str = Field(..., min_length=6)
    email: str = Field(..., min_length=3)
    owner_address: str = Field(..., min_length=3)
    identity_type: str = "Aadhaar / PAN"
    identity_ref: str = Field(..., min_length=3)

    # Property details
    property_name: Optional[str] = None
    full_address: str = Field(..., min_length=4)
    neighborhood: str = "Kolkata"
    lat: float = 22.5515
    lng: float = 88.3532
    property_type: PropertyType
    approx_area_sqft: int = Field(default=600, ge=50, le=500000)
    estimated_capacity: int = Field(default=4, ge=1, le=500)
    vehicle_types: List[str] = Field(default_factory=lambda: ["Cars"])

    # Facilities
    facilities: Dict[str, Any] = Field(default_factory=dict)

    # Documents & Legal Declaration
    documents: List[DocumentUploadItem] = Field(default_factory=list)
    legal_declaration: bool


class PropertyStatusUpdateRequest(BaseModel):
    status: ApplicationStatus
    verification_notes: Optional[str] = None
    verified_capacity: Optional[int] = Field(default=None, ge=1, le=500)
    hourly_rate: Optional[int] = Field(default=None, ge=10, le=2000)
    daily_rate: Optional[int] = Field(default=None, ge=50, le=10000)
    compensation_rate_per_slot_day: Optional[int] = Field(default=None, ge=5, le=2000)


class PropertyInspectionRequest(BaseModel):
    scheduled_date: str
    result: Literal["scheduled", "passed", "failed", "info_required"]
    verified_capacity: int = Field(..., ge=0, le=500)
    notes: str = ""


class PrivateBookingCreateRequest(BaseModel):
    property_id: str
    slot_id: Optional[str] = None
    vehicle_reg: str = Field(..., min_length=3)
    vehicle_type: str = "Cars"
    booking_mode: Literal["hourly", "daily"] = "hourly"
    start_time_ms: int
    end_time_ms: int
    payment_ref: Optional[str] = None


class PrivateBookingCancelRequest(BaseModel):
    reason: Optional[str] = "Cancelled by customer"


class AttendantCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=2)
    mobile: str = Field(..., min_length=6)
    email: str = Field(..., min_length=3)
    id_proof_ref: str = Field(..., min_length=3)
    assigned_property_id: Optional[str] = None
    monthly_salary: int = Field(default=14000, ge=1000, le=200000)


class AttendantAssignRequest(BaseModel):
    property_id: str


class AttendantShiftCreateRequest(BaseModel):
    property_id: str
    shift_date: str
    shift_window: str
    attendance_status: Literal["scheduled", "present", "absent", "leave"] = "scheduled"
    replacement_attendant_id: Optional[str] = None
    notes: str = ""


class ParkingSessionEntryRequest(BaseModel):
    property_id: str
    slot_id: Optional[str] = None
    booking_id: Optional[str] = None
    booking_pin: Optional[str] = None
    qr_payload: Optional[str] = None
    vehicle_reg: str = Field(..., min_length=3)
    notes: str = ""


class QrScanRequest(BaseModel):
    property_id: Optional[str] = None
    qr_payload: Optional[str] = None
    qr_image_b64: Optional[str] = None
    vehicle_reg: Optional[str] = None
    check_in: bool = True
    notes: str = "QR verified at parking entry gate"


class ParkingSessionExitRequest(BaseModel):
    session_id: str
    notes: str = ""


class IncidentReportRequest(BaseModel):
    property_id: str
    severity: Literal["low", "medium", "high", "critical"] = "medium"
    category: str = "operational"
    description: str = Field(..., min_length=3)


class CompensationRateRequest(BaseModel):
    property_id: str
    rate_per_occupied_slot_day: int = Field(..., ge=5, le=5000)
    effective_from: str = "2026-11-01"
    effective_to: str = "2027-10-31"
    terms_summary: str = "Standard ParkView Centralized Management Agreement"


class SettlementCalculateRequest(BaseModel):
    property_id: str
    period_month: str  # YYYY-MM
    operating_days: int = Field(default=30, ge=1, le=31)
    adjustments: int = 0
    notes: str = ""


class SettlementPayRequest(BaseModel):
    payment_method: str = "NEFT / IMPS"
    reference_no: Optional[str] = None


class OperatingExpenseRequest(BaseModel):
    property_id: str
    period_month: str
    category: Literal[
        "attendant_salary",
        "maintenance",
        "utilities",
        "payment_processing",
        "refund",
        "other",
    ]
    description: str = Field(..., min_length=2)
    amount: int = Field(..., ge=1, le=5000000)


class SubscriptionPlanCreateRequest(BaseModel):
    property_id: Optional[str] = None
    name: str = Field(..., min_length=2)
    duration_months: Literal[1, 3, 6, 12]
    price: int = Field(..., ge=100, le=500000)
    vehicle_type: str = "Cars"


class SubscriptionCreateRequest(BaseModel):
    plan_id: str
    property_id: str
    vehicle_reg: str = Field(..., min_length=3)
    start_date: str
    auto_renew: bool = True


class AutoCareServiceCreateRequest(BaseModel):
    tier: Literal["Basic", "Standard", "Premium", "Single"]
    name: str = Field(..., min_length=2)
    description: str
    washes_per_month: int = Field(default=2, ge=1, le=31)
    interior_cleans_per_month: int = Field(default=0, ge=0, le=31)
    price: int = Field(..., ge=50, le=50000)


class AutoCareProviderCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=2)
    mobile: str = Field(..., min_length=6)
    assigned_property_id: Optional[str] = None


class AutoCareBookingCreateRequest(BaseModel):
    service_id: str
    property_id: str
    subscription_id: Optional[str] = None
    vehicle_reg: str = Field(..., min_length=3)
    scheduled_date: str

    @field_validator("scheduled_date")
    @classmethod
    def validate_scheduled_date(cls, value: str) -> str:
        try:
            scheduled_date = date.fromisoformat(value)
        except ValueError as exc:
            raise ValueError("scheduled_date must use YYYY-MM-DD format") from exc
        if scheduled_date < date.today():
            raise ValueError("scheduled_date cannot be in the past")
        return value


class AutoCareBookingStatusRequest(BaseModel):
    status: Literal["pending", "assigned", "in_progress", "completed", "cancelled"]
    provider_id: Optional[str] = None
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    feedback: Optional[str] = None


class PartnerSupportRequest(BaseModel):
    property_id: str
    category: str = "partnership_inquiry"
    description: str = Field(..., min_length=3)
