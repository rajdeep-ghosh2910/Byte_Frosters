from __future__ import annotations

import json
from typing import Any, Dict, Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from .db_models import Base


class PropertyOwnerModel(Base):
    __tablename__ = "property_owners"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    full_name: Mapped[str] = mapped_column(String(160))
    mobile: Mapped[str] = mapped_column(String(40), index=True)
    email: Mapped[str] = mapped_column(String(160), index=True)
    address: Mapped[str] = mapped_column(String(300))
    identity_type: Mapped[str] = mapped_column(String(64), default="Aadhaar / PAN")
    identity_ref: Mapped[str] = mapped_column(String(120))
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "userId": self.user_id,
            "fullName": self.full_name,
            "mobile": self.mobile,
            "email": self.email,
            "address": self.address,
            "identityType": self.identity_type,
            "identityRef": self.identity_ref,
            "verified": self.verified,
            "createdAt": self.created_at_ms,
        }


class PrivatePropertyModel(Base):
    __tablename__ = "private_properties"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_code: Mapped[Optional[str]] = mapped_column(
        String(32), unique=True, index=True, nullable=True
    )
    owner_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("property_owners.id", ondelete="CASCADE"), index=True
    )
    owner_user_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    linked_location_id: Mapped[Optional[str]] = mapped_column(
        String(80), index=True, nullable=True
    )

    property_name: Mapped[str] = mapped_column(String(200))
    full_address: Mapped[str] = mapped_column(String(320))
    neighborhood: Mapped[str] = mapped_column(String(160), default="Kolkata")
    lat: Mapped[float] = mapped_column(Float, default=22.5515)
    lng: Mapped[float] = mapped_column(Float, default=88.3532)
    property_type: Mapped[str] = mapped_column(String(64))
    approx_area_sqft: Mapped[int] = mapped_column(Integer, default=600)
    estimated_capacity: Mapped[int] = mapped_column(Integer, default=4)
    verified_capacity: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    vehicle_types_json: Mapped[str] = mapped_column(Text, default='["Cars"]')
    facilities_json: Mapped[str] = mapped_column(Text, default="{}")
    legal_declaration: Mapped[bool] = mapped_column(Boolean, default=False)

    status: Mapped[str] = mapped_column(String(40), default="Submitted", index=True)
    hourly_rate: Mapped[int] = mapped_column(Integer, default=50)
    daily_rate: Mapped[int] = mapped_column(Integer, default=350)
    verification_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)
    updated_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyCode": self.property_code,
            "ownerId": self.owner_id,
            "ownerUserId": self.owner_user_id,
            "linkedLocationId": self.linked_location_id,
            "propertyName": self.property_name,
            "fullAddress": self.full_address,
            "neighborhood": self.neighborhood,
            "lat": self.lat,
            "lng": self.lng,
            "propertyType": self.property_type,
            "approxAreaSqft": self.approx_area_sqft,
            "estimatedCapacity": self.estimated_capacity,
            "verifiedCapacity": self.verified_capacity,
            "vehicleTypes": json.loads(self.vehicle_types_json or "[]"),
            "facilities": json.loads(self.facilities_json or "{}"),
            "legalDeclaration": self.legal_declaration,
            "status": self.status,
            "hourlyRate": self.hourly_rate,
            "dailyRate": self.daily_rate,
            "verificationNotes": self.verification_notes,
            "createdAt": self.created_at_ms,
            "updatedAt": self.updated_at_ms,
        }


class PropertyDocumentModel(Base):
    __tablename__ = "property_documents"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("private_properties.id", ondelete="CASCADE"), index=True
    )
    doc_type: Mapped[str] = mapped_column(String(64))  # ownership_proof | id_proof | photo | other
    file_name: Mapped[str] = mapped_column(String(200))
    mime_type: Mapped[str] = mapped_column(String(80), default="image/jpeg")
    content_data: Mapped[str] = mapped_column(Text, default="")
    uploaded_by: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "docType": self.doc_type,
            "fileName": self.file_name,
            "mimeType": self.mime_type,
            "contentData": self.content_data,
            "createdAt": self.created_at_ms,
        }


class PropertyInspectionModel(Base):
    __tablename__ = "property_inspections"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("private_properties.id", ondelete="CASCADE"), index=True
    )
    inspector_user_id: Mapped[str] = mapped_column(String(64))
    scheduled_date: Mapped[str] = mapped_column(String(40))
    result: Mapped[str] = mapped_column(String(40))  # passed | failed | info_required | scheduled
    verified_capacity: Mapped[int] = mapped_column(Integer, default=0)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "inspectorUserId": self.inspector_user_id,
            "scheduledDate": self.scheduled_date,
            "result": self.result,
            "verifiedCapacity": self.verified_capacity,
            "notes": self.notes,
            "createdAt": self.created_at_ms,
        }


class PropertyAgreementModel(Base):
    __tablename__ = "property_agreements"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("private_properties.id", ondelete="CASCADE"), index=True
    )
    agreement_code: Mapped[str] = mapped_column(String(48), unique=True)
    compensation_rate_per_slot_day: Mapped[int] = mapped_column(Integer)
    effective_from: Mapped[str] = mapped_column(String(32))
    effective_to: Mapped[str] = mapped_column(String(32))
    signed_by_owner: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[str] = mapped_column(String(32), default="active")
    terms_summary: Mapped[str] = mapped_column(Text, default="")
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "agreementCode": self.agreement_code,
            "compensationRatePerSlotDay": self.compensation_rate_per_slot_day,
            "effectiveFrom": self.effective_from,
            "effectiveTo": self.effective_to,
            "signedByOwner": self.signed_by_owner,
            "status": self.status,
            "termsSummary": self.terms_summary,
            "createdAt": self.created_at_ms,
        }


class PrivateBookingModel(Base):
    __tablename__ = "private_bookings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("private_properties.id", ondelete="CASCADE"), index=True
    )
    location_id: Mapped[str] = mapped_column(String(80), index=True)
    slot_id: Mapped[str] = mapped_column(String(32), index=True)
    customer_user_id: Mapped[str] = mapped_column(String(64), index=True)
    vehicle_reg: Mapped[str] = mapped_column(String(32))
    vehicle_type: Mapped[str] = mapped_column(String(32), default="Cars")
    booking_mode: Mapped[str] = mapped_column(String(24), default="hourly")  # hourly | daily | monthly
    start_time_ms: Mapped[int] = mapped_column(BigInteger, index=True)
    end_time_ms: Mapped[int] = mapped_column(BigInteger, index=True)
    amount_paid: Mapped[int] = mapped_column(Integer)
    payment_status: Mapped[str] = mapped_column(String(24), default="paid")
    payment_ref: Mapped[str] = mapped_column(String(80), default="")
    booking_pin: Mapped[str] = mapped_column(String(16))
    qr_payload: Mapped[str] = mapped_column(String(240))
    status: Mapped[str] = mapped_column(String(24), default="confirmed", index=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "locationId": self.location_id,
            "slotId": self.slot_id,
            "customerUserId": self.customer_user_id,
            "vehicleReg": self.vehicle_reg,
            "vehicleType": self.vehicle_type,
            "bookingMode": self.booking_mode,
            "startTime": self.start_time_ms,
            "endTime": self.end_time_ms,
            "amountPaid": self.amount_paid,
            "paymentStatus": self.payment_status,
            "paymentRef": self.payment_ref,
            "bookingPin": self.booking_pin,
            "qrPayload": self.qr_payload,
            "status": self.status,
            "createdAt": self.created_at_ms,
        }


class ParkingSessionModel(Base):
    __tablename__ = "parking_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    booking_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    property_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("private_properties.id", ondelete="CASCADE"), index=True
    )
    slot_id: Mapped[str] = mapped_column(String(32), index=True)
    attendant_user_id: Mapped[str] = mapped_column(String(64), index=True)
    vehicle_reg: Mapped[str] = mapped_column(String(32))
    entry_time_ms: Mapped[int] = mapped_column(BigInteger)
    exit_time_ms: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="active", index=True)
    notes: Mapped[str] = mapped_column(Text, default="")

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "bookingId": self.booking_id,
            "propertyId": self.property_id,
            "slotId": self.slot_id,
            "attendantUserId": self.attendant_user_id,
            "vehicleReg": self.vehicle_reg,
            "entryTime": self.entry_time_ms,
            "exitTime": self.exit_time_ms,
            "status": self.status,
            "notes": self.notes,
        }


class AttendantModel(Base):
    __tablename__ = "attendants"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    full_name: Mapped[str] = mapped_column(String(160))
    mobile: Mapped[str] = mapped_column(String(40))
    email: Mapped[str] = mapped_column(String(160))
    id_proof_ref: Mapped[str] = mapped_column(String(120))
    verified: Mapped[bool] = mapped_column(Boolean, default=True)
    assigned_property_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="active")
    monthly_salary: Mapped[int] = mapped_column(Integer, default=14000)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "userId": self.user_id,
            "fullName": self.full_name,
            "mobile": self.mobile,
            "email": self.email,
            "idProofRef": self.id_proof_ref,
            "verified": self.verified,
            "assignedPropertyId": self.assigned_property_id,
            "status": self.status,
            "monthlySalary": self.monthly_salary,
            "createdAt": self.created_at_ms,
        }


class AttendantShiftModel(Base):
    __tablename__ = "attendant_shifts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    attendant_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("attendants.id", ondelete="CASCADE"), index=True
    )
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    shift_date: Mapped[str] = mapped_column(String(32))
    shift_window: Mapped[str] = mapped_column(String(64))
    attendance_status: Mapped[str] = mapped_column(String(24), default="scheduled")
    replacement_attendant_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="")

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "attendantId": self.attendant_id,
            "propertyId": self.property_id,
            "shiftDate": self.shift_date,
            "shiftWindow": self.shift_window,
            "attendanceStatus": self.attendance_status,
            "replacementAttendantId": self.replacement_attendant_id,
            "notes": self.notes,
        }


class OccupancyRecordModel(Base):
    __tablename__ = "occupancy_records"
    __table_args__ = (
        UniqueConstraint(
            "property_id",
            "slot_id",
            "record_date",
            "source_type",
            "source_id",
            name="uq_occupancy_dedup",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    slot_id: Mapped[str] = mapped_column(String(32), index=True)
    record_date: Mapped[str] = mapped_column(String(16), index=True)
    source_type: Mapped[str] = mapped_column(String(24))  # booking | subscription | session
    source_id: Mapped[str] = mapped_column(String(64))
    slot_day_fraction: Mapped[float] = mapped_column(Float, default=1.0)
    billable: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "slotId": self.slot_id,
            "recordDate": self.record_date,
            "sourceType": self.source_type,
            "sourceId": self.source_id,
            "slotDayFraction": self.slot_day_fraction,
            "billable": self.billable,
            "createdAt": self.created_at_ms,
        }


class OwnerCompensationRateModel(Base):
    __tablename__ = "owner_compensation_rates"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    rate_per_occupied_slot_day: Mapped[int] = mapped_column(Integer)
    effective_from: Mapped[str] = mapped_column(String(32))
    configured_by: Mapped[str] = mapped_column(String(64))
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "ratePerOccupiedSlotDay": self.rate_per_occupied_slot_day,
            "effectiveFrom": self.effective_from,
            "configuredBy": self.configured_by,
            "createdAt": self.created_at_ms,
        }


class OwnerSettlementModel(Base):
    __tablename__ = "owner_settlements"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    settlement_code: Mapped[str] = mapped_column(String(48), unique=True)
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    owner_id: Mapped[str] = mapped_column(String(64), index=True)
    period_month: Mapped[str] = mapped_column(String(16), index=True)  # YYYY-MM
    verified_capacity: Mapped[int] = mapped_column(Integer)
    operating_days: Mapped[int] = mapped_column(Integer, default=30)
    billable_occupied_slot_days: Mapped[float] = mapped_column(Float)
    occupancy_pct: Mapped[float] = mapped_column(Float)
    rate_per_slot_day: Mapped[int] = mapped_column(Integer)
    gross_payout: Mapped[int] = mapped_column(Integer)
    adjustments: Mapped[int] = mapped_column(Integer, default=0)
    net_payout: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(24), default="calculated", index=True)
    approved_by: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    paid_at_ms: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "settlementCode": self.settlement_code,
            "propertyId": self.property_id,
            "ownerId": self.owner_id,
            "periodMonth": self.period_month,
            "verifiedCapacity": self.verified_capacity,
            "operatingDays": self.operating_days,
            "billableOccupiedSlotDays": self.billable_occupied_slot_days,
            "occupancyPct": self.occupancy_pct,
            "ratePerSlotDay": self.rate_per_slot_day,
            "grossPayout": self.gross_payout,
            "adjustments": self.adjustments,
            "netPayout": self.net_payout,
            "status": self.status,
            "approvedBy": self.approved_by,
            "paidAt": self.paid_at_ms,
            "notes": self.notes,
            "createdAt": self.created_at_ms,
        }


class OwnerPayoutModel(Base):
    __tablename__ = "owner_payouts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    settlement_id: Mapped[str] = mapped_column(String(64), index=True)
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    owner_id: Mapped[str] = mapped_column(String(64), index=True)
    amount: Mapped[int] = mapped_column(Integer)
    payment_method: Mapped[str] = mapped_column(String(48), default="NEFT / IMPS")
    reference_no: Mapped[str] = mapped_column(String(80))
    paid_by: Mapped[str] = mapped_column(String(64))
    paid_at_ms: Mapped[int] = mapped_column(BigInteger)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "settlementId": self.settlement_id,
            "propertyId": self.property_id,
            "ownerId": self.owner_id,
            "amount": self.amount,
            "paymentMethod": self.payment_method,
            "referenceNo": self.reference_no,
            "paidBy": self.paid_by,
            "paidAt": self.paid_at_ms,
        }


class OperatingExpenseModel(Base):
    __tablename__ = "operating_expenses"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    period_month: Mapped[str] = mapped_column(String(16), index=True)
    category: Mapped[str] = mapped_column(String(48))
    description: Mapped[str] = mapped_column(String(240))
    amount: Mapped[int] = mapped_column(Integer)
    recorded_by: Mapped[str] = mapped_column(String(64))
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "periodMonth": self.period_month,
            "category": self.category,
            "description": self.description,
            "amount": self.amount,
            "recordedBy": self.recorded_by,
            "createdAt": self.created_at_ms,
        }


class SubscriptionPlanModel(Base):
    __tablename__ = "subscription_plans"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(160))
    duration_months: Mapped[int] = mapped_column(Integer)
    price: Mapped[int] = mapped_column(Integer)
    vehicle_type: Mapped[str] = mapped_column(String(32), default="Cars")
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "name": self.name,
            "durationMonths": self.duration_months,
            "price": self.price,
            "vehicleType": self.vehicle_type,
            "active": self.active,
        }


class MonthlySubscriptionModel(Base):
    __tablename__ = "monthly_subscriptions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    plan_id: Mapped[str] = mapped_column(String(64), index=True)
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    customer_user_id: Mapped[str] = mapped_column(String(64), index=True)
    reserved_slot_id: Mapped[str] = mapped_column(String(32), index=True)
    vehicle_reg: Mapped[str] = mapped_column(String(32))
    start_date: Mapped[str] = mapped_column(String(32))
    end_date: Mapped[str] = mapped_column(String(32))
    amount_paid: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(24), default="active", index=True)
    auto_renew: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "planId": self.plan_id,
            "propertyId": self.property_id,
            "customerUserId": self.customer_user_id,
            "reservedSlotId": self.reserved_slot_id,
            "vehicleReg": self.vehicle_reg,
            "startDate": self.start_date,
            "endDate": self.end_date,
            "amountPaid": self.amount_paid,
            "status": self.status,
            "autoRenew": self.auto_renew,
            "createdAt": self.created_at_ms,
        }


class AutoCareProviderModel(Base):
    __tablename__ = "autocare_providers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    full_name: Mapped[str] = mapped_column(String(160))
    mobile: Mapped[str] = mapped_column(String(40))
    assigned_property_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    verified: Mapped[bool] = mapped_column(Boolean, default=True)
    rating: Mapped[float] = mapped_column(Float, default=4.8)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "userId": self.user_id,
            "fullName": self.full_name,
            "mobile": self.mobile,
            "assignedPropertyId": self.assigned_property_id,
            "verified": self.verified,
            "rating": self.rating,
            "active": self.active,
        }


class AutoCareServiceModel(Base):
    __tablename__ = "autocare_services"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tier: Mapped[str] = mapped_column(String(32))  # Basic | Standard | Premium | Single
    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(String(280))
    washes_per_month: Mapped[int] = mapped_column(Integer, default=2)
    interior_cleans_per_month: Mapped[int] = mapped_column(Integer, default=0)
    price: Mapped[int] = mapped_column(Integer)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "tier": self.tier,
            "name": self.name,
            "description": self.description,
            "washesPerMonth": self.washes_per_month,
            "interiorCleansPerMonth": self.interior_cleans_per_month,
            "price": self.price,
            "active": self.active,
        }


class AutoCareBookingModel(Base):
    __tablename__ = "autocare_bookings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    service_id: Mapped[str] = mapped_column(String(64), index=True)
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    customer_user_id: Mapped[str] = mapped_column(String(64), index=True)
    subscription_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    provider_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    vehicle_reg: Mapped[str] = mapped_column(String(32))
    scheduled_date: Mapped[str] = mapped_column(String(32))
    amount_paid: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(24), default="pending", index=True)
    rating: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    feedback: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "serviceId": self.service_id,
            "propertyId": self.property_id,
            "customerUserId": self.customer_user_id,
            "subscriptionId": self.subscription_id,
            "providerId": self.provider_id,
            "vehicleReg": self.vehicle_reg,
            "scheduledDate": self.scheduled_date,
            "amountPaid": self.amount_paid,
            "status": self.status,
            "rating": self.rating,
            "feedback": self.feedback,
            "createdAt": self.created_at_ms,
        }


class PropertyIncidentModel(Base):
    __tablename__ = "property_incidents"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    property_id: Mapped[str] = mapped_column(String(64), index=True)
    session_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    reported_by_user_id: Mapped[str] = mapped_column(String(64))
    severity: Mapped[str] = mapped_column(String(24), default="medium")
    category: Mapped[str] = mapped_column(String(64), default="operational")
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(24), default="open")
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "propertyId": self.property_id,
            "sessionId": self.session_id,
            "reportedByUserId": self.reported_by_user_id,
            "severity": self.severity,
            "category": self.category,
            "description": self.description,
            "status": self.status,
            "createdAt": self.created_at_ms,
        }


class ConcertModel(Base):
    __tablename__ = "concerts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organizer_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    venue: Mapped[str] = mapped_column(String(200))
    venue_address: Mapped[str] = mapped_column(String(320))
    event_date: Mapped[str] = mapped_column(String(32), index=True)
    start_time: Mapped[str] = mapped_column(String(16))
    end_time: Mapped[str] = mapped_column(String(16))
    expected_audience: Mapped[int] = mapped_column(Integer)
    requested_capacity: Mapped[int] = mapped_column(Integer)
    confirmed_capacity: Mapped[int] = mapped_column(Integer, default=0)
    coordination_fee_per_space: Mapped[int] = mapped_column(Integer, default=10)
    estimated_coordination_fee: Mapped[int] = mapped_column(Integer, default=0)
    final_coordination_fee: Mapped[int] = mapped_column(Integer, default=0)
    organiser_payment_status: Mapped[str] = mapped_column(
        String(24), default="pending"
    )
    status: Mapped[str] = mapped_column(String(32), default="draft", index=True)
    approval_notes: Mapped[str] = mapped_column(Text, default="")
    reviewed_by: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)
    updated_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)


class ConcertProviderAllocationModel(Base):
    __tablename__ = "concert_provider_allocations"
    __table_args__ = (
        UniqueConstraint("concert_id", "provider_id", name="uq_concert_provider"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    concert_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("concerts.id", ondelete="CASCADE"), index=True
    )
    provider_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("private_properties.id"), index=True
    )
    confirmed_capacity: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(24), default="confirmed")
    assigned_by: Mapped[str] = mapped_column(String(64))
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)


class ConcertCoordinationPaymentModel(Base):
    __tablename__ = "concert_coordination_payments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    concert_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("concerts.id", ondelete="CASCADE"), index=True
    )
    organizer_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    confirmed_capacity: Mapped[int] = mapped_column(Integer)
    fee_per_space: Mapped[int] = mapped_column(Integer)
    coordination_fee_total: Mapped[int] = mapped_column(Integer, default=0)
    total_amount: Mapped[int] = mapped_column(Integer)
    payment_method: Mapped[str] = mapped_column(String(24))
    status: Mapped[str] = mapped_column(String(24), default="pending", index=True)
    transaction_id: Mapped[Optional[str]] = mapped_column(
        String(80), unique=True, nullable=True
    )
    gateway: Mapped[str] = mapped_column(String(40), default="mock_sandbox")
    refunded_amount: Mapped[int] = mapped_column(Integer, default=0)
    reviewed_by: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    refund_reason: Mapped[str] = mapped_column(Text, default="")
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)
    updated_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)


class ConcertWorkflowRequestModel(Base):
    __tablename__ = "concert_workflow_requests"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    concert_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("concerts.id", ondelete="CASCADE"), index=True
    )
    organizer_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    request_type: Mapped[str] = mapped_column(String(32))
    additional_capacity: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    reason: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(24), default="pending", index=True)
    reviewed_by: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    review_notes: Mapped[str] = mapped_column(Text, default="")
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)


class PropertyAuditLogModel(Base):
    __tablename__ = "property_audit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    actor_user_id: Mapped[str] = mapped_column(String(64), index=True)
    actor_role: Mapped[str] = mapped_column(String(32))
    action: Mapped[str] = mapped_column(String(120), index=True)
    entity_type: Mapped[str] = mapped_column(String(64))
    entity_id: Mapped[str] = mapped_column(String(64))
    details_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at_ms: Mapped[int] = mapped_column(BigInteger, default=0)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "actorUserId": self.actor_user_id,
            "actorRole": self.actor_role,
            "action": self.action,
            "entityType": self.entity_type,
            "entityId": self.entity_id,
            "details": json.loads(self.details_json or "{}"),
            "createdAt": self.created_at_ms,
        }
