from __future__ import annotations

import json
import math
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..db_models import (
    ParkingLocationModel,
    ParkingSlotModel,
    ParkingZoneModel,
    UserModel,
    WalletTransactionModel,
)
from ..private_models import (
    AttendantModel,
    AttendantShiftModel,
    AutoCareBookingModel,
    AutoCareProviderModel,
    AutoCareServiceModel,
    MonthlySubscriptionModel,
    OccupancyRecordModel,
    OperatingExpenseModel,
    OwnerCompensationRateModel,
    OwnerPayoutModel,
    OwnerSettlementModel,
    ParkingSessionModel,
    PrivateBookingModel,
    PrivatePropertyModel,
    PropertyAgreementModel,
    PropertyAuditLogModel,
    PropertyDocumentModel,
    PropertyIncidentModel,
    PropertyInspectionModel,
    PropertyOwnerModel,
    SubscriptionPlanModel,
)
from ..private_schemas import (
    AttendantCreateRequest,
    AttendantShiftCreateRequest,
    AutoCareBookingCreateRequest,
    AutoCareBookingStatusRequest,
    AutoCareProviderCreateRequest,
    AutoCareServiceCreateRequest,
    CompensationRateRequest,
    DocumentUploadItem,
    IncidentReportRequest,
    OperatingExpenseRequest,
    ParkingSessionEntryRequest,
    PrivateBookingCreateRequest,
    PropertyApplyRequest,
    PropertyInspectionRequest,
    PropertyStatusUpdateRequest,
    SettlementCalculateRequest,
    SettlementPayRequest,
    SubscriptionCreateRequest,
    SubscriptionPlanCreateRequest,
)
from ..rbac import canonical_role, record_audit_log
from ..redis_layer import redis_layer
from .booking_service import BookingService


def _now_ms() -> int:
    return int(time.time() * 1000)


def _today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlng / 2) ** 2
    )
    return round(2 * r * math.asin(math.sqrt(a)), 2)


class PrivateNetworkService:
    """
    Core service layer for the ParkView Private Parking Network:
    - Property Partner onboarding, verification, inspection, unique IDs (PV-KOL-XXX), and activation
    - Unified Customer discovery, overlap-safe booking, and monthly reserved-slot subscriptions
    - Attendant management, entry/exit session tracking, and incident reporting
    - Occupancy-based owner compensation, finance-approved monthly settlements, and P&L reporting
    - ParkView AutoCare packages and provider tracking
    """

    # ------------------------------------------------------------------
    # 1. PROPERTY APPLICATION, VERIFICATION & ADMIN ACTIVATION
    # ------------------------------------------------------------------

    @classmethod
    async def apply_property(
        cls,
        session: AsyncSession,
        *,
        payload: PropertyApplyRequest,
        applicant_user: Optional[Dict[str, Any]],
    ) -> Dict[str, Any]:
        if not payload.legal_declaration:
            raise HTTPException(
                status_code=400,
                detail="Legal authority declaration must be accepted before submission",
            )

        now_ms = _now_ms()
        user_id = applicant_user["id"] if applicant_user else None

        owner = None
        if user_id:
            owner = await session.scalar(
                select(PropertyOwnerModel).where(PropertyOwnerModel.user_id == user_id)
            )
        if not owner:
            owner = await session.scalar(
                select(PropertyOwnerModel).where(
                    PropertyOwnerModel.email == payload.email.strip().lower()
                )
            )

        if not owner:
            owner = PropertyOwnerModel(
                id=f"own-{uuid.uuid4().hex[:8]}",
                user_id=user_id,
                full_name=payload.full_name.strip(),
                mobile=payload.mobile.strip(),
                email=payload.email.strip().lower(),
                address=payload.owner_address.strip(),
                identity_type=payload.identity_type,
                identity_ref=payload.identity_ref.strip(),
                verified=False,
                created_at_ms=now_ms,
            )
            session.add(owner)
            await session.flush()

        prop_id = f"prop-{uuid.uuid4().hex[:8]}"
        prop_name = (
            payload.property_name.strip()
            if payload.property_name and payload.property_name.strip()
            else f"{payload.neighborhood} {payload.property_type}"
        )

        prop = PrivatePropertyModel(
            id=prop_id,
            property_code=None,
            owner_id=owner.id,
            owner_user_id=user_id,
            property_name=prop_name,
            full_address=payload.full_address.strip(),
            neighborhood=payload.neighborhood.strip() or "Kolkata",
            lat=payload.lat,
            lng=payload.lng,
            property_type=payload.property_type,
            approx_area_sqft=payload.approx_area_sqft,
            estimated_capacity=payload.estimated_capacity,
            vehicle_types_json=json.dumps(payload.vehicle_types),
            facilities_json=json.dumps(payload.facilities),
            legal_declaration=True,
            status="Submitted",
            created_at_ms=now_ms,
            updated_at_ms=now_ms,
        )
        session.add(prop)

        for doc in payload.documents:
            session.add(
                PropertyDocumentModel(
                    id=f"doc-{uuid.uuid4().hex[:8]}",
                    property_id=prop_id,
                    doc_type=doc.doc_type,
                    file_name=doc.file_name,
                    mime_type=doc.mime_type,
                    content_data=doc.content_data,
                    uploaded_by=user_id,
                    created_at_ms=now_ms,
                )
            )

        await record_audit_log(
            session,
            actor_user_id=user_id or owner.id,
            actor_role=applicant_user["role"] if applicant_user else "PROPERTY_OWNER",
            action="PROPERTY_APPLICATION_SUBMITTED",
            entity_type="private_property",
            entity_id=prop_id,
            details={"property_name": prop_name, "estimated_capacity": payload.estimated_capacity},
        )
        await session.commit()
        await session.refresh(prop)
        return {
            "message": "Your property application has been submitted successfully. Our ParkView verification team will review your application.",
            "property": prop.to_dict(),
            "owner": owner.to_dict(),
        }

    @classmethod
    async def update_property_application(
        cls,
        session: AsyncSession,
        *,
        property_id: str,
        payload: PropertyApplyRequest,
        applicant: Dict[str, Any],
    ) -> Dict[str, Any]:
        if not payload.legal_declaration:
            raise HTTPException(
                status_code=400,
                detail="Legal authority declaration must be accepted before resubmission",
            )

        prop = await session.get(PrivatePropertyModel, property_id)
        if not prop:
            raise HTTPException(status_code=404, detail="Private property not found")
        if prop.status != "More Information Required":
            raise HTTPException(
                status_code=409,
                detail="This application cannot be edited unless more information was requested",
            )

        owner = await session.get(PropertyOwnerModel, prop.owner_id)
        if not owner or (
            prop.owner_user_id != applicant["id"]
            and owner.email.lower() != str(applicant.get("identifier", "")).lower()
        ):
            raise HTTPException(status_code=403, detail="Access denied to another owner's application")

        owner.user_id = applicant["id"]
        owner.full_name = payload.full_name.strip()
        owner.mobile = payload.mobile.strip()
        owner.email = payload.email.strip().lower()
        owner.address = payload.owner_address.strip()
        owner.identity_type = payload.identity_type
        owner.identity_ref = payload.identity_ref.strip()

        prop.property_name = (
            payload.property_name.strip()
            if payload.property_name and payload.property_name.strip()
            else f"{payload.neighborhood} {payload.property_type}"
        )
        prop.full_address = payload.full_address.strip()
        prop.neighborhood = payload.neighborhood.strip() or "Kolkata"
        prop.lat = payload.lat
        prop.lng = payload.lng
        prop.property_type = payload.property_type
        prop.approx_area_sqft = payload.approx_area_sqft
        prop.estimated_capacity = payload.estimated_capacity
        prop.vehicle_types_json = json.dumps(payload.vehicle_types)
        prop.facilities_json = json.dumps(payload.facilities)
        prop.status = "Under Review"
        prop.verification_notes = None
        prop.updated_at_ms = _now_ms()

        for document in payload.documents:
            session.add(
                PropertyDocumentModel(
                    id=f"doc-{uuid.uuid4().hex[:8]}",
                    property_id=prop.id,
                    doc_type=document.doc_type,
                    file_name=document.file_name,
                    mime_type=document.mime_type,
                    content_data=document.content_data,
                    uploaded_by=applicant["id"],
                    created_at_ms=prop.updated_at_ms,
                )
            )

        await record_audit_log(
            session,
            actor_user_id=applicant["id"],
            actor_role=applicant["role"],
            action="PROPERTY_APPLICATION_RESUBMITTED",
            entity_type="private_property",
            entity_id=prop.id,
            details={"documents_added": len(payload.documents)},
        )
        await session.commit()
        await session.refresh(prop)
        return {
            "property": prop.to_dict(),
            "message": "Additional information submitted. Your application is under review.",
        }

    @classmethod
    async def add_documents(
        cls,
        session: AsyncSession,
        *,
        property_id: str,
        docs: List[DocumentUploadItem],
        actor: Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        prop = await session.get(PrivatePropertyModel, property_id)
        if not prop:
            raise HTTPException(status_code=404, detail="Property not found")
        now_ms = _now_ms()
        created: List[Dict[str, Any]] = []
        for doc in docs:
            row = PropertyDocumentModel(
                id=f"doc-{uuid.uuid4().hex[:8]}",
                property_id=property_id,
                doc_type=doc.doc_type,
                file_name=doc.file_name,
                mime_type=doc.mime_type,
                content_data=doc.content_data,
                uploaded_by=actor["id"],
                created_at_ms=now_ms,
            )
            session.add(row)
            created.append(row.to_dict())
        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="PROPERTY_DOCUMENTS_UPLOADED",
            entity_type="private_property",
            entity_id=property_id,
            details={"count": len(created)},
        )
        await session.commit()
        return created

    @classmethod
    async def list_my_properties(
        cls, session: AsyncSession, user: Dict[str, Any]
    ) -> List[Dict[str, Any]]:
        owner = await session.scalar(
            select(PropertyOwnerModel).where(
                (PropertyOwnerModel.user_id == user["id"])
                | (PropertyOwnerModel.email == user["identifier"].lower())
            )
        )
        if not owner:
            rows = (
                await session.scalars(
                    select(PrivatePropertyModel).where(
                        PrivatePropertyModel.owner_user_id == user["id"]
                    )
                )
            ).all()
        else:
            rows = (
                await session.scalars(
                    select(PrivatePropertyModel).where(
                        (PrivatePropertyModel.owner_id == owner.id)
                        | (PrivatePropertyModel.owner_user_id == user["id"])
                    )
                )
            ).all()
        return [await cls._enrich_property_summary(session, p) for p in rows]

    @classmethod
    async def list_all_properties(
        cls, session: AsyncSession, status_filter: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        stmt = select(PrivatePropertyModel).order_by(PrivatePropertyModel.created_at_ms.desc())
        if status_filter:
            stmt = stmt.where(PrivatePropertyModel.status == status_filter)
        rows = (await session.scalars(stmt)).all()
        return [await cls._enrich_property_summary(session, p) for p in rows]

    @classmethod
    async def _enrich_property_summary(
        cls, session: AsyncSession, prop: PrivatePropertyModel
    ) -> Dict[str, Any]:
        d = prop.to_dict()
        owner = await session.get(PropertyOwnerModel, prop.owner_id)
        rate = await session.scalar(
            select(OwnerCompensationRateModel)
            .where(OwnerCompensationRateModel.property_id == prop.id)
            .order_by(OwnerCompensationRateModel.created_at_ms.desc())
        )
        docs = (
            await session.scalars(
                select(PropertyDocumentModel).where(
                    PropertyDocumentModel.property_id == prop.id
                )
            )
        ).all()
        d["owner"] = owner.to_dict() if owner else None
        d["compensationRate"] = rate.rate_per_occupied_slot_day if rate else None
        d["documentCount"] = len(docs)
        return d

    @classmethod
    async def get_property_detail(
        cls, session: AsyncSession, property_id: str, actor: Dict[str, Any]
    ) -> Dict[str, Any]:
        prop = await session.get(PrivatePropertyModel, property_id)
        if not prop:
            raise HTTPException(status_code=404, detail="Private property not found")

        # Enforce owner isolation when PROPERTY_OWNER requests detail
        if actor["role"].lower() == "property_owner":
            owner = await session.get(PropertyOwnerModel, prop.owner_id)
            if (
                prop.owner_user_id != actor["id"]
                and (not owner or owner.email != actor["identifier"].lower())
            ):
                raise HTTPException(status_code=403, detail="Access denied to another owner's property")

        owner = await session.get(PropertyOwnerModel, prop.owner_id)
        docs = (
            await session.scalars(
                select(PropertyDocumentModel).where(PropertyDocumentModel.property_id == property_id)
            )
        ).all()
        inspections = (
            await session.scalars(
                select(PropertyInspectionModel)
                .where(PropertyInspectionModel.property_id == property_id)
                .order_by(PropertyInspectionModel.created_at_ms.desc())
            )
        ).all()
        agreement = await session.scalar(
            select(PropertyAgreementModel)
            .where(PropertyAgreementModel.property_id == property_id)
            .order_by(PropertyAgreementModel.created_at_ms.desc())
        )
        rate = await session.scalar(
            select(OwnerCompensationRateModel)
            .where(OwnerCompensationRateModel.property_id == property_id)
            .order_by(OwnerCompensationRateModel.created_at_ms.desc())
        )
        attendants = (
            await session.scalars(
                select(AttendantModel).where(AttendantModel.assigned_property_id == property_id)
            )
        ).all()
        bookings = (
            await session.scalars(
                select(PrivateBookingModel)
                .where(PrivateBookingModel.property_id == property_id)
                .order_by(PrivateBookingModel.created_at_ms.desc())
            )
        ).all()
        settlements = (
            await session.scalars(
                select(OwnerSettlementModel)
                .where(OwnerSettlementModel.property_id == property_id)
                .order_by(OwnerSettlementModel.created_at_ms.desc())
            )
        ).all()
        expenses = (
            await session.scalars(
                select(OperatingExpenseModel)
                .where(OperatingExpenseModel.property_id == property_id)
                .order_by(OperatingExpenseModel.created_at_ms.desc())
            )
        ).all()
        incidents = (
            await session.scalars(
                select(PropertyIncidentModel)
                .where(PropertyIncidentModel.property_id == property_id)
                .order_by(PropertyIncidentModel.created_at_ms.desc())
            )
        ).all()
        slots = []
        if prop.linked_location_id:
            slot_rows = (
                await session.scalars(
                    select(ParkingSlotModel)
                    .where(ParkingSlotModel.location_id == prop.linked_location_id)
                    .order_by(ParkingSlotModel.row_idx, ParkingSlotModel.col_idx)
                )
            ).all()
            slots = [s.to_dict() for s in slot_rows]

        return {
            "property": prop.to_dict(),
            "owner": owner.to_dict() if owner else None,
            "documents": [d.to_dict() for d in docs],
            "inspections": [i.to_dict() for i in inspections],
            "agreement": agreement.to_dict() if agreement else None,
            "compensationRate": rate.to_dict() if rate else None,
            "slots": slots,
            "attendants": [a.to_dict() for a in attendants],
            "bookings": [b.to_dict() for b in bookings],
            "settlements": [s.to_dict() for s in settlements],
            "expenses": [e.to_dict() for e in expenses],
            "incidents": [inc.to_dict() for inc in incidents],
        }

    @classmethod
    async def record_inspection(
        cls,
        session: AsyncSession,
        *,
        property_id: str,
        payload: PropertyInspectionRequest,
        inspector: Dict[str, Any],
    ) -> Dict[str, Any]:
        prop = await session.get(PrivatePropertyModel, property_id)
        if not prop:
            raise HTTPException(status_code=404, detail="Property not found")

        now_ms = _now_ms()
        insp = PropertyInspectionModel(
            id=f"insp-{uuid.uuid4().hex[:8]}",
            property_id=property_id,
            inspector_user_id=inspector["id"],
            scheduled_date=payload.scheduled_date,
            result=payload.result,
            verified_capacity=payload.verified_capacity,
            notes=payload.notes,
            created_at_ms=now_ms,
        )
        session.add(insp)
        if payload.verified_capacity > 0:
            prop.verified_capacity = payload.verified_capacity
        if payload.result == "scheduled":
            prop.status = "Inspection Scheduled"
        elif payload.result == "passed":
            prop.status = "Approved"
            if not prop.property_code:
                prop.property_code = await cls._generate_property_code(session)
        elif payload.result == "info_required":
            prop.status = "More Information Required"
        elif payload.result == "failed":
            prop.status = "Rejected"
        prop.verification_notes = payload.notes or prop.verification_notes
        prop.updated_at_ms = now_ms

        await record_audit_log(
            session,
            actor_user_id=inspector["id"],
            actor_role=inspector["role"],
            action="PROPERTY_INSPECTION_RECORDED",
            entity_type="private_property",
            entity_id=property_id,
            details={"result": payload.result, "verified_capacity": payload.verified_capacity},
        )
        await session.commit()
        await session.refresh(insp)
        await session.refresh(prop)
        return {"inspection": insp.to_dict(), "property": prop.to_dict()}

    @classmethod
    async def _generate_property_code(cls, session: AsyncSession) -> str:
        count = await session.scalar(
            select(func.count(PrivatePropertyModel.id)).where(
                PrivatePropertyModel.property_code.is_not(None)
            )
        )
        seq = int(count or 0) + 1
        while True:
            candidate = f"PV-KOL-{seq:03d}"
            exists = await session.scalar(
                select(PrivatePropertyModel.id).where(
                    PrivatePropertyModel.property_code == candidate
                )
            )
            if not exists:
                return candidate
            seq += 1

    @classmethod
    async def update_property_status(
        cls,
        session: AsyncSession,
        *,
        property_id: str,
        payload: PropertyStatusUpdateRequest,
        actor: Dict[str, Any],
    ) -> Dict[str, Any]:
        prop = await session.get(PrivatePropertyModel, property_id)
        if not prop:
            raise HTTPException(status_code=404, detail="Property not found")

        now_ms = _now_ms()
        if payload.verified_capacity is not None:
            prop.verified_capacity = payload.verified_capacity
        if payload.hourly_rate is not None:
            prop.hourly_rate = payload.hourly_rate
        if payload.daily_rate is not None:
            prop.daily_rate = payload.daily_rate
        if payload.verification_notes is not None:
            prop.verification_notes = payload.verification_notes

        if payload.status in ("Approved", "Agreement Pending", "Active") and not prop.property_code:
            prop.property_code = await cls._generate_property_code(session)

        if payload.compensation_rate_per_slot_day is not None:
            await cls.configure_compensation_rate(
                session,
                payload=CompensationRateRequest(
                    property_id=property_id,
                    rate_per_occupied_slot_day=payload.compensation_rate_per_slot_day,
                ),
                actor=actor,
                auto_commit=False,
            )

        prop.status = payload.status
        prop.updated_at_ms = now_ms

        owner = await session.get(PropertyOwnerModel, prop.owner_id)
        if owner and payload.status in ("Approved", "Active"):
            owner.verified = True

        # Activate into main ParkView Driver Discovery & Redis Live Availability!
        linked_location: Optional[Dict[str, Any]] = None
        if payload.status == "Active":
            capacity = prop.verified_capacity or prop.estimated_capacity
            if capacity < 1:
                raise HTTPException(status_code=400, detail="Verified capacity must be >= 1 to activate")
            linked_location = await cls._sync_property_to_parking_location(session, prop, capacity)
        elif payload.status == "Suspended" and prop.linked_location_id:
            loc = await session.get(ParkingLocationModel, prop.linked_location_id)
            if loc:
                loc.visible_to = "suspended"

        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="PROPERTY_STATUS_UPDATED",
            entity_type="private_property",
            entity_id=property_id,
            details={"status": payload.status, "property_code": prop.property_code},
        )
        await session.commit()
        await session.refresh(prop)

        if linked_location:
            await redis_layer.sync_location_availability(linked_location)

        return {"property": prop.to_dict(), "location": linked_location}

    @classmethod
    async def _sync_property_to_parking_location(
        cls, session: AsyncSession, prop: PrivatePropertyModel, capacity: int
    ) -> Dict[str, Any]:
        loc_id = prop.linked_location_id or f"priv-{prop.property_code.lower() if prop.property_code else prop.id}"
        prop.linked_location_id = loc_id
        facilities = json.loads(prop.facilities_json or "{}")
        features = ["Verified Private Partner", "ParkView Managed"]
        if facilities.get("covered"):
            features.append("Covered Parking")
        if facilities.get("cctv"):
            features.append("CCTV Monitored")
        if facilities.get("gated"):
            features.append("Gated Access")
        if facilities.get("lighting"):
            features.append("24/7 Lighting")

        existing_loc = await session.scalar(
            select(ParkingLocationModel)
            .where(ParkingLocationModel.id == loc_id)
            .options(
                selectinload(ParkingLocationModel.zones).selectinload(
                    ParkingZoneModel.slots
                )
            )
        )
        if existing_loc:
            existing_loc.name = prop.property_name
            existing_loc.price_per_hour = prop.hourly_rate
            existing_loc.visible_to = "all"
            existing_loc.features_json = json.dumps(features)
            await BookingService._recompute_location_counts(session, existing_loc)
            await session.flush()
            return existing_loc.to_dict()

        cols = min(6, max(2, math.ceil(capacity / 2)))
        rows = math.ceil(capacity / cols)
        zone_id = f"{loc_id}-z1"

        loc = ParkingLocationModel(
            id=loc_id,
            name=prop.property_name,
            subtitle=f"{prop.property_type} • {prop.property_code or 'ParkView Partner'}",
            category="PRIVATE_PROPERTY",
            neighborhood=prop.neighborhood,
            address=prop.full_address,
            distance_km=1.4,
            walk_minutes=3,
            walk_destination=prop.neighborhood,
            price_per_hour=prop.hourly_rate,
            min_hours=1,
            rating=4.8,
            total_spots=capacity,
            available_spots=capacity,
            visible_to="all",
            coord_x=52.0,
            coord_y=52.0,
            open_hours="24 Hours (Managed)",
            features_json=json.dumps(features),
            image_gradient="from-emerald-950 via-emerald-900 to-slate-900",
            owner_user_id=prop.owner_user_id,
        )
        zone = ParkingZoneModel(
            id=zone_id,
            location_id=loc_id,
            label=f"{prop.property_code or 'Partner'} — Managed Bays",
            short_label="Zone A",
            rows=rows,
            cols=cols,
            aisle_after_rows_json=json.dumps([0] if rows > 1 else []),
            entry_label="Main Gate IN",
            exit_label="Main Gate OUT",
        )
        for idx in range(capacity):
            r, c = divmod(idx, cols)
            sid = f"P-{chr(65 + r)}{c + 1:02d}"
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
        await session.flush()
        return loc.to_dict()

    # ------------------------------------------------------------------
    # 2. CUSTOMER SEARCH & OVERLAP-SAFE PRIVATE BOOKING
    # ------------------------------------------------------------------

    @classmethod
    async def search_private_parking(
        cls,
        session: AsyncSession,
        *,
        q: Optional[str] = None,
        vehicle_type: Optional[str] = None,
        covered: Optional[bool] = None,
        security: Optional[bool] = None,
        lat: Optional[float] = None,
        lng: Optional[float] = None,
    ) -> List[Dict[str, Any]]:
        rows = (
            await session.scalars(
                select(PrivatePropertyModel).where(PrivatePropertyModel.status == "Active")
            )
        ).all()

        results: List[Dict[str, Any]] = []
        query = (q or "").strip().lower()
        for prop in rows:
            if query and (
                query not in prop.property_name.lower()
                and query not in prop.neighborhood.lower()
                and query not in prop.full_address.lower()
            ):
                continue
            v_types = json.loads(prop.vehicle_types_json or "[]")
            if vehicle_type and vehicle_type not in v_types:
                continue
            fac = json.loads(prop.facilities_json or "{}")
            if covered is True and not fac.get("covered"):
                continue
            if security is True and not (fac.get("cctv") or fac.get("gated") or fac.get("security")):
                continue

            item = prop.to_dict()
            loc = (
                await session.get(ParkingLocationModel, prop.linked_location_id)
                if prop.linked_location_id
                else None
            )
            item["availableSlots"] = loc.available_spots if loc else (prop.verified_capacity or prop.estimated_capacity)
            item["totalSlots"] = loc.total_spots if loc else (prop.verified_capacity or prop.estimated_capacity)
            item["distanceKm"] = (
                _haversine_km(lat, lng, prop.lat, prop.lng)
                if lat is not None and lng is not None
                else 1.4
            )
            results.append(item)

        results.sort(key=lambda x: x["distanceKm"])
        return results

    @classmethod
    async def get_property_availability(
        cls, session: AsyncSession, property_id: str
    ) -> Dict[str, Any]:
        prop = await session.get(PrivatePropertyModel, property_id)
        if not prop or prop.status != "Active":
            raise HTTPException(status_code=404, detail="Active private property not found")

        slots: List[Dict[str, Any]] = []
        if prop.linked_location_id:
            slot_rows = (
                await session.scalars(
                    select(ParkingSlotModel)
                    .where(ParkingSlotModel.location_id == prop.linked_location_id)
                    .order_by(ParkingSlotModel.row_idx, ParkingSlotModel.col_idx)
                )
            ).all()
            slots = [s.to_dict() for s in slot_rows]

        active_subs = (
            await session.scalars(
                select(MonthlySubscriptionModel).where(
                    MonthlySubscriptionModel.property_id == property_id,
                    MonthlySubscriptionModel.status == "active",
                )
            )
        ).all()
        reserved_map = {s.reserved_slot_id: s.id for s in active_subs}

        for s in slots:
            if s["id"] in reserved_map:
                s["monthlyReserved"] = True
                s["subscriptionId"] = reserved_map[s["id"]]

        return {
            "property": prop.to_dict(),
            "slots": slots,
            "availableCount": sum(
                1 for s in slots if s["status"] == "available" and not s.get("monthlyReserved")
            ),
            "totalCount": len(slots),
        }

    @classmethod
    async def create_private_booking(
        cls,
        session: AsyncSession,
        *,
        payload: PrivateBookingCreateRequest,
        customer: Dict[str, Any],
    ) -> Dict[str, Any]:
        if payload.end_time_ms <= payload.start_time_ms:
            raise HTTPException(status_code=400, detail="End time must be after start time")

        prop = await session.get(PrivatePropertyModel, payload.property_id)
        if not prop or prop.status != "Active" or not prop.linked_location_id:
            raise HTTPException(status_code=404, detail="Active private property not found")

        # Check all slots in linked location
        slot_rows = (
            await session.scalars(
                select(ParkingSlotModel)
                .where(ParkingSlotModel.location_id == prop.linked_location_id)
                .order_by(ParkingSlotModel.row_idx, ParkingSlotModel.col_idx)
            )
        ).all()

        # Find monthly reserved slots (must NEVER be allocated to other customers)
        active_subs = (
            await session.scalars(
                select(MonthlySubscriptionModel).where(
                    MonthlySubscriptionModel.property_id == prop.id,
                    MonthlySubscriptionModel.status == "active",
                )
            )
        ).all()
        monthly_reserved_slots = {s.reserved_slot_id for s in active_subs}

        async def _slot_has_overlap(candidate_slot_id: str) -> bool:
            overlap = await session.scalar(
                select(PrivateBookingModel).where(
                    PrivateBookingModel.property_id == prop.id,
                    PrivateBookingModel.slot_id == candidate_slot_id,
                    PrivateBookingModel.status.in_(["confirmed", "checked_in"]),
                    PrivateBookingModel.start_time_ms < payload.end_time_ms,
                    PrivateBookingModel.end_time_ms > payload.start_time_ms,
                )
            )
            return overlap is not None

        chosen_slot: Optional[ParkingSlotModel] = None
        if payload.slot_id:
            chosen_slot = next((s for s in slot_rows if s.id == payload.slot_id), None)
            if not chosen_slot:
                raise HTTPException(status_code=404, detail=f"Slot {payload.slot_id} not found")
            if chosen_slot.status == "blocked":
                raise HTTPException(status_code=409, detail=f"Slot {payload.slot_id} is blocked")
            if chosen_slot.id in monthly_reserved_slots:
                raise HTTPException(
                    status_code=409,
                    detail=f"Slot {payload.slot_id} is reserved by a ParkView Monthly subscriber",
                )
            if await _slot_has_overlap(chosen_slot.id):
                raise HTTPException(
                    status_code=409,
                    detail=f"Slot {payload.slot_id} already has an overlapping booking in this time window",
                )
        else:
            for candidate in slot_rows:
                if candidate.status in ("blocked",):
                    continue
                if candidate.id in monthly_reserved_slots:
                    continue
                if not await _slot_has_overlap(candidate.id):
                    chosen_slot = candidate
                    break
            if not chosen_slot:
                raise HTTPException(
                    status_code=409,
                    detail="No unreserved parking slots are available for the selected time range",
                )

        duration_hours = max(
            1, math.ceil((payload.end_time_ms - payload.start_time_ms) / 3600000)
        )
        if payload.booking_mode == "daily":
            days = max(1, math.ceil(duration_hours / 24))
            amount = days * prop.daily_rate
        else:
            amount = duration_hours * prop.hourly_rate

        now_ms = _now_ms()
        booking_id = f"PVB-{uuid.uuid4().hex[:6].upper()}"
        pin = f"{uuid.uuid4().int % 900000 + 100000}"
        qr_payload = f"PARKVIEW:{prop.property_code or prop.id}:{booking_id}:{chosen_slot.id}:{pin}"

        booking = PrivateBookingModel(
            id=booking_id,
            property_id=prop.id,
            location_id=prop.linked_location_id,
            slot_id=chosen_slot.id,
            customer_user_id=customer["id"],
            vehicle_reg=payload.vehicle_reg.strip().upper(),
            vehicle_type=payload.vehicle_type,
            booking_mode=payload.booking_mode,
            start_time_ms=payload.start_time_ms,
            end_time_ms=payload.end_time_ms,
            amount_paid=amount,
            payment_status="paid",
            payment_ref=payload.payment_ref or f"PAY-{uuid.uuid4().hex[:8].upper()}",
            booking_pin=pin,
            qr_payload=qr_payload,
            status="confirmed",
            created_at_ms=now_ms,
        )
        session.add(booking)

        # Record billable occupancy for the booked date
        rec_date = datetime.fromtimestamp(payload.start_time_ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
        fraction = min(1.0, round(duration_hours / 12.0, 2)) if payload.booking_mode == "hourly" else 1.0
        session.add(
            OccupancyRecordModel(
                id=f"occ-{uuid.uuid4().hex[:8]}",
                property_id=prop.id,
                slot_id=chosen_slot.id,
                record_date=rec_date,
                source_type="booking",
                source_id=booking_id,
                slot_day_fraction=max(0.25, fraction),
                billable=True,
                created_at_ms=now_ms,
            )
        )

        # Mark slot held until check-in
        chosen_slot.status = "held"
        chosen_slot.held_until_ms = payload.end_time_ms
        loc = await session.get(ParkingLocationModel, prop.linked_location_id)
        if loc:
            await BookingService._recompute_location_counts(session, loc)

        await record_audit_log(
            session,
            actor_user_id=customer["id"],
            actor_role=customer["role"],
            action="PRIVATE_BOOKING_CREATED",
            entity_type="private_booking",
            entity_id=booking_id,
            details={"property_id": prop.id, "slot_id": chosen_slot.id, "amount": amount},
        )
        await session.commit()
        await session.refresh(booking)

        await redis_layer.update_slot_status_cache(
            prop.linked_location_id, chosen_slot.zone_id, chosen_slot.id, "held", available_delta=-1
        )
        return booking.to_dict()

    @classmethod
    async def cancel_private_booking(
        cls,
        session: AsyncSession,
        *,
        booking_id: str,
        actor: Dict[str, Any],
        reason: str = "Cancelled by customer",
    ) -> Dict[str, Any]:
        booking = await session.get(PrivateBookingModel, booking_id)
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")
        if (
            booking.customer_user_id != actor["id"]
            and actor["role"].lower() not in ("super_admin", "operations_manager")
        ):
            raise HTTPException(status_code=403, detail="Cannot cancel another user's booking")
        if booking.status in ("completed", "cancelled"):
            raise HTTPException(status_code=409, detail=f"Booking is already {booking.status}")

        booking.status = "cancelled"
        # Mark occupancy non-billable on cancellation and record refund
        occ_rows = (
            await session.scalars(
                select(OccupancyRecordModel).where(
                    OccupancyRecordModel.source_type == "booking",
                    OccupancyRecordModel.source_id == booking_id,
                )
            )
        ).all()
        for o in occ_rows:
            o.billable = False

        now_ms = _now_ms()
        session.add(
            OperatingExpenseModel(
                id=f"exp-{uuid.uuid4().hex[:8]}",
                property_id=booking.property_id,
                period_month=datetime.now(timezone.utc).strftime("%Y-%m"),
                category="refund",
                description=f"Booking refund {booking.id}: {reason}",
                amount=booking.amount_paid,
                recorded_by=actor["id"],
                created_at_ms=now_ms,
            )
        )

        slot = await session.scalar(
            select(ParkingSlotModel).where(
                ParkingSlotModel.location_id == booking.location_id,
                ParkingSlotModel.id == booking.slot_id,
            )
        )
        if slot and slot.status == "held":
            slot.status = "available"
            slot.held_until_ms = None
            loc = await session.get(ParkingLocationModel, booking.location_id)
            if loc:
                await BookingService._recompute_location_counts(session, loc)
            await redis_layer.update_slot_status_cache(
                booking.location_id, slot.zone_id, slot.id, "available", available_delta=1
            )

        await session.commit()
        await session.refresh(booking)
        return booking.to_dict()

    # ------------------------------------------------------------------
    # 3. ATTENDANT MANAGEMENT & VEHICLE ENTRY / EXIT SESSIONS
    # ------------------------------------------------------------------

    @classmethod
    async def register_attendant(
        cls,
        session: AsyncSession,
        *,
        payload: AttendantCreateRequest,
        actor: Dict[str, Any],
    ) -> Dict[str, Any]:
        att = AttendantModel(
            id=f"att-{uuid.uuid4().hex[:8]}",
            full_name=payload.full_name.strip(),
            mobile=payload.mobile.strip(),
            email=payload.email.strip().lower(),
            id_proof_ref=payload.id_proof_ref.strip(),
            verified=True,
            assigned_property_id=payload.assigned_property_id,
            status="active",
            monthly_salary=payload.monthly_salary,
            created_at_ms=_now_ms(),
        )
        session.add(att)
        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="ATTENDANT_REGISTERED",
            entity_type="attendant",
            entity_id=att.id,
            details={"name": att.full_name, "property_id": payload.assigned_property_id},
        )
        await session.commit()
        await session.refresh(att)
        return att.to_dict()

    @classmethod
    async def list_attendants(cls, session: AsyncSession) -> List[Dict[str, Any]]:
        rows = (await session.scalars(select(AttendantModel))).all()
        shifts = (await session.scalars(select(AttendantShiftModel))).all()
        out: List[Dict[str, Any]] = []
        for a in rows:
            d = a.to_dict()
            d["shifts"] = [s.to_dict() for s in shifts if s.attendant_id == a.id]
            out.append(d)
        return out

    @classmethod
    async def assign_attendant(
        cls, session: AsyncSession, *, attendant_id: str, property_id: str, actor: Dict[str, Any]
    ) -> Dict[str, Any]:
        att = await session.get(AttendantModel, attendant_id)
        prop = await session.get(PrivatePropertyModel, property_id)
        if not att or not prop:
            raise HTTPException(status_code=404, detail="Attendant or property not found")
        att.assigned_property_id = property_id
        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="ATTENDANT_ASSIGNED",
            entity_type="attendant",
            entity_id=attendant_id,
            details={"property_id": property_id},
        )
        await session.commit()
        await session.refresh(att)
        return att.to_dict()

    @classmethod
    async def create_shift(
        cls,
        session: AsyncSession,
        *,
        attendant_id: str,
        payload: AttendantShiftCreateRequest,
        actor: Dict[str, Any],
    ) -> Dict[str, Any]:
        att = await session.get(AttendantModel, attendant_id)
        if not att:
            raise HTTPException(status_code=404, detail="Attendant not found")
        shift = AttendantShiftModel(
            id=f"shf-{uuid.uuid4().hex[:8]}",
            attendant_id=attendant_id,
            property_id=payload.property_id,
            shift_date=payload.shift_date,
            shift_window=payload.shift_window,
            attendance_status=payload.attendance_status,
            replacement_attendant_id=payload.replacement_attendant_id,
            notes=payload.notes,
        )
        session.add(shift)
        await session.commit()
        await session.refresh(shift)
        return shift.to_dict()

    @classmethod
    async def record_entry(
        cls,
        session: AsyncSession,
        *,
        payload: ParkingSessionEntryRequest,
        attendant: Dict[str, Any],
    ) -> Dict[str, Any]:
        prop = await session.get(PrivatePropertyModel, payload.property_id)
        if not prop or prop.status != "Active" or not prop.linked_location_id:
            raise HTTPException(status_code=404, detail="Active private property not found")

        booking: Optional[PrivateBookingModel] = None
        if payload.booking_id:
            booking = await session.get(PrivateBookingModel, payload.booking_id)
        elif getattr(payload, "qr_payload", None):
            qr_tok = payload.qr_payload.strip()
            booking = await session.scalar(
                select(PrivateBookingModel).where(
                    PrivateBookingModel.property_id == prop.id,
                    PrivateBookingModel.qr_payload == qr_tok,
                    PrivateBookingModel.status == "confirmed",
                )
            )
            if not booking:
                pin_candidate = qr_tok.split(":")[-1].split("|")[-1].strip()
                booking = await session.scalar(
                    select(PrivateBookingModel).where(
                        PrivateBookingModel.property_id == prop.id,
                        PrivateBookingModel.booking_pin == pin_candidate,
                        PrivateBookingModel.status == "confirmed",
                    )
                )
        elif payload.booking_pin:
            pin_or_qr = payload.booking_pin.strip()
            booking = await session.scalar(
                select(PrivateBookingModel).where(
                    PrivateBookingModel.property_id == prop.id,
                    (
                        (PrivateBookingModel.booking_pin == pin_or_qr)
                        | (PrivateBookingModel.qr_payload == pin_or_qr)
                    ),
                    PrivateBookingModel.status == "confirmed",
                )
            )

        slot_id = payload.slot_id or (booking.slot_id if booking else None)
        if not slot_id:
            # Allocate first available non-monthly slot
            active_subs = (
                await session.scalars(
                    select(MonthlySubscriptionModel).where(
                        MonthlySubscriptionModel.property_id == prop.id,
                        MonthlySubscriptionModel.status == "active",
                    )
                )
            ).all()
            reserved = {s.reserved_slot_id for s in active_subs}
            slots = (
                await session.scalars(
                    select(ParkingSlotModel).where(
                        ParkingSlotModel.location_id == prop.linked_location_id
                    )
                )
            ).all()
            free = next((s for s in slots if s.status == "available" and s.id not in reserved), None)
            if not free:
                raise HTTPException(status_code=409, detail="No open slots available for walk-in entry")
            slot_id = free.id

        slot = await session.scalar(
            select(ParkingSlotModel).where(
                ParkingSlotModel.location_id == prop.linked_location_id,
                ParkingSlotModel.id == slot_id,
            )
        )
        if not slot:
            raise HTTPException(status_code=404, detail="Slot not found")
        if slot.status == "blocked":
            raise HTTPException(status_code=409, detail="Blocked slot cannot accept vehicles")

        now_ms = _now_ms()
        sess_row = ParkingSessionModel(
            id=f"ses-{uuid.uuid4().hex[:8]}",
            booking_id=booking.id if booking else None,
            property_id=prop.id,
            slot_id=slot_id,
            attendant_user_id=attendant["id"],
            vehicle_reg=payload.vehicle_reg.strip().upper(),
            entry_time_ms=now_ms,
            status="active",
            notes=payload.notes,
        )
        session.add(sess_row)
        if booking:
            booking.status = "checked_in"

        was_avail = slot.status == "available"
        slot.status = "taken"
        slot.held_until_ms = None

        # Ensure verified occupancy record exists
        rec_date = _today_str()
        src_type = "booking" if booking else "session"
        src_id = booking.id if booking else sess_row.id
        existing_occ = await session.scalar(
            select(OccupancyRecordModel).where(
                OccupancyRecordModel.property_id == prop.id,
                OccupancyRecordModel.slot_id == slot_id,
                OccupancyRecordModel.record_date == rec_date,
                OccupancyRecordModel.source_type == src_type,
                OccupancyRecordModel.source_id == src_id,
            )
        )
        if not existing_occ:
            session.add(
                OccupancyRecordModel(
                    id=f"occ-{uuid.uuid4().hex[:8]}",
                    property_id=prop.id,
                    slot_id=slot_id,
                    record_date=rec_date,
                    source_type=src_type,
                    source_id=src_id,
                    slot_day_fraction=1.0,
                    billable=True,
                    created_at_ms=now_ms,
                )
            )

        loc = await session.get(ParkingLocationModel, prop.linked_location_id)
        if loc:
            await BookingService._recompute_location_counts(session, loc)

        await record_audit_log(
            session,
            actor_user_id=attendant["id"],
            actor_role=attendant["role"],
            action="VEHICLE_ENTRY_LOGGED",
            entity_type="parking_session",
            entity_id=sess_row.id,
            details={"property_id": prop.id, "slot_id": slot_id, "vehicle_reg": sess_row.vehicle_reg},
        )
        await session.commit()
        await session.refresh(sess_row)
        await redis_layer.update_slot_status_cache(
            prop.linked_location_id, slot.zone_id, slot.id, "taken", available_delta=-1 if was_avail else 0
        )
        return sess_row.to_dict()

    @classmethod
    async def record_exit(
        cls,
        session: AsyncSession,
        *,
        session_id: str,
        notes: str,
        attendant: Dict[str, Any],
    ) -> Dict[str, Any]:
        sess_row = await session.get(ParkingSessionModel, session_id)
        if not sess_row:
            raise HTTPException(status_code=404, detail="Parking session not found")
        if sess_row.status == "completed":
            raise HTTPException(status_code=409, detail="Session already exited")

        now_ms = _now_ms()
        sess_row.exit_time_ms = now_ms
        sess_row.status = "completed"
        if notes:
            sess_row.notes = notes

        if sess_row.booking_id:
            b = await session.get(PrivateBookingModel, sess_row.booking_id)
            if b:
                b.status = "completed"

        prop = await session.get(PrivatePropertyModel, sess_row.property_id)
        if prop and prop.linked_location_id:
            # Do NOT release back to open walk-in pool if dedicated to an active Monthly Subscriber
            active_sub = await session.scalar(
                select(MonthlySubscriptionModel).where(
                    MonthlySubscriptionModel.property_id == prop.id,
                    MonthlySubscriptionModel.reserved_slot_id == sess_row.slot_id,
                    MonthlySubscriptionModel.status == "active",
                )
            )
            slot = await session.scalar(
                select(ParkingSlotModel).where(
                    ParkingSlotModel.location_id == prop.linked_location_id,
                    ParkingSlotModel.id == sess_row.slot_id,
                )
            )
            if slot:
                next_status = "held" if active_sub else "available"
                slot.status = next_status
                loc = await session.get(ParkingLocationModel, prop.linked_location_id)
                if loc:
                    await BookingService._recompute_location_counts(session, loc)
                await redis_layer.update_slot_status_cache(
                    prop.linked_location_id,
                    slot.zone_id,
                    slot.id,
                    next_status,
                    available_delta=0 if active_sub else 1,
                )

        await record_audit_log(
            session,
            actor_user_id=attendant["id"],
            actor_role=attendant["role"],
            action="VEHICLE_EXIT_LOGGED",
            entity_type="parking_session",
            entity_id=sess_row.id,
            details={"property_id": sess_row.property_id, "slot_id": sess_row.slot_id},
        )
        await session.commit()
        await session.refresh(sess_row)
        return sess_row.to_dict()

    @classmethod
    async def report_incident(
        cls,
        session: AsyncSession,
        *,
        session_id: Optional[str],
        payload: IncidentReportRequest,
        actor: Dict[str, Any],
    ) -> Dict[str, Any]:
        inc = PropertyIncidentModel(
            id=f"inc-{uuid.uuid4().hex[:8]}",
            property_id=payload.property_id,
            session_id=session_id,
            reported_by_user_id=actor["id"],
            severity=payload.severity,
            category=payload.category,
            description=payload.description,
            status="open",
            created_at_ms=_now_ms(),
        )
        session.add(inc)
        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="INCIDENT_REPORTED",
            entity_type="property_incident",
            entity_id=inc.id,
            details={"property_id": payload.property_id, "severity": payload.severity},
        )
        await session.commit()
        await session.refresh(inc)
        return inc.to_dict()

    # ------------------------------------------------------------------
    # 4. OCCUPANCY-BASED COMPENSATION, SETTLEMENTS & FINANCE
    # ------------------------------------------------------------------

    @classmethod
    async def configure_compensation_rate(
        cls,
        session: AsyncSession,
        *,
        payload: CompensationRateRequest,
        actor: Dict[str, Any],
        auto_commit: bool = True,
    ) -> Dict[str, Any]:
        prop = await session.get(PrivatePropertyModel, payload.property_id)
        if not prop:
            raise HTTPException(status_code=404, detail="Property not found")

        now_ms = _now_ms()
        rate = OwnerCompensationRateModel(
            id=f"rate-{uuid.uuid4().hex[:8]}",
            property_id=payload.property_id,
            rate_per_occupied_slot_day=payload.rate_per_occupied_slot_day,
            effective_from=payload.effective_from,
            configured_by=actor["id"],
            created_at_ms=now_ms,
        )
        agreement = PropertyAgreementModel(
            id=f"agr-{uuid.uuid4().hex[:8]}",
            property_id=payload.property_id,
            agreement_code=f"AGR-{prop.property_code or prop.id.upper()}-{uuid.uuid4().hex[:4].upper()}",
            compensation_rate_per_slot_day=payload.rate_per_occupied_slot_day,
            effective_from=payload.effective_from,
            effective_to=payload.effective_to,
            signed_by_owner=True,
            status="active",
            terms_summary=payload.terms_summary,
            created_at_ms=now_ms,
        )
        session.add(rate)
        session.add(agreement)
        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="OWNER_COMPENSATION_RATE_SET",
            entity_type="private_property",
            entity_id=payload.property_id,
            details={"rate_per_slot_day": payload.rate_per_occupied_slot_day},
        )
        if auto_commit:
            await session.commit()
            await session.refresh(rate)
        return rate.to_dict()

    @classmethod
    async def calculate_settlement(
        cls,
        session: AsyncSession,
        *,
        payload: SettlementCalculateRequest,
        actor: Dict[str, Any],
    ) -> Dict[str, Any]:
        prop = await session.get(PrivatePropertyModel, payload.property_id)
        if not prop:
            raise HTTPException(status_code=404, detail="Property not found")

        rate_row = await session.scalar(
            select(OwnerCompensationRateModel)
            .where(OwnerCompensationRateModel.property_id == prop.id)
            .order_by(OwnerCompensationRateModel.created_at_ms.desc())
        )
        if not rate_row:
            raise HTTPException(
                status_code=400,
                detail="Contractual compensation rate must be configured before settlement calculation",
            )

        capacity = prop.verified_capacity or prop.estimated_capacity
        # 1. Sum verified booking/session occupancy records for the period month
        occ_rows = (
            await session.scalars(
                select(OccupancyRecordModel).where(
                    OccupancyRecordModel.property_id == prop.id,
                    OccupancyRecordModel.record_date.startswith(payload.period_month),
                    OccupancyRecordModel.billable.is_(True),
                )
            )
        ).all()
        booking_slot_days = sum(o.slot_day_fraction for o in occ_rows if o.source_type != "subscription")

        # 2. Monthly subscribers with exclusively reserved slots count as full billable occupancy
        # during the contracted period even when vehicle is temporarily away
        active_subs = (
            await session.scalars(
                select(MonthlySubscriptionModel).where(
                    MonthlySubscriptionModel.property_id == prop.id,
                    MonthlySubscriptionModel.status == "active",
                )
            )
        ).all()
        subscription_slot_days = len(active_subs) * payload.operating_days

        billable_slot_days = round(
            min(capacity * payload.operating_days, booking_slot_days + subscription_slot_days),
            2,
        )
        total_possible = max(1, capacity * payload.operating_days)
        occupancy_pct = round((billable_slot_days / total_possible) * 100.0, 2)
        gross_payout = round(billable_slot_days * rate_row.rate_per_occupied_slot_day)
        net_payout = max(0, gross_payout + payload.adjustments)

        settlement = OwnerSettlementModel(
            id=f"set-{uuid.uuid4().hex[:8]}",
            settlement_code=f"STL-{prop.property_code or prop.id.upper()}-{payload.period_month}-{uuid.uuid4().hex[:3].upper()}",
            property_id=prop.id,
            owner_id=prop.owner_id,
            period_month=payload.period_month,
            verified_capacity=capacity,
            operating_days=payload.operating_days,
            billable_occupied_slot_days=billable_slot_days,
            occupancy_pct=occupancy_pct,
            rate_per_slot_day=rate_row.rate_per_occupied_slot_day,
            gross_payout=gross_payout,
            adjustments=payload.adjustments,
            net_payout=net_payout,
            status="calculated",
            notes=payload.notes,
            created_at_ms=_now_ms(),
        )
        session.add(settlement)
        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="SETTLEMENT_CALCULATED",
            entity_type="owner_settlement",
            entity_id=settlement.id,
            details={"net_payout": net_payout, "billable_slot_days": billable_slot_days},
        )
        await session.commit()
        await session.refresh(settlement)
        return settlement.to_dict()

    @classmethod
    async def approve_settlement(
        cls, session: AsyncSession, *, settlement_id: str, actor: Dict[str, Any]
    ) -> Dict[str, Any]:
        settlement = await session.get(OwnerSettlementModel, settlement_id)
        if not settlement:
            raise HTTPException(status_code=404, detail="Settlement not found")
        if settlement.status == "paid":
            raise HTTPException(status_code=409, detail="Settlement already paid")
        settlement.status = "finance_approved"
        settlement.approved_by = actor["id"]
        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="SETTLEMENT_FINANCE_APPROVED",
            entity_type="owner_settlement",
            entity_id=settlement_id,
        )
        await session.commit()
        await session.refresh(settlement)
        return settlement.to_dict()

    @classmethod
    async def pay_settlement(
        cls,
        session: AsyncSession,
        *,
        settlement_id: str,
        payload: SettlementPayRequest,
        actor: Dict[str, Any],
    ) -> Dict[str, Any]:
        settlement = await session.get(OwnerSettlementModel, settlement_id)
        if not settlement:
            raise HTTPException(status_code=404, detail="Settlement not found")
        if settlement.status != "finance_approved":
            raise HTTPException(
                status_code=409,
                detail="Settlement must be approved by Finance Manager before payout release",
            )

        now_ms = _now_ms()
        payout = OwnerPayoutModel(
            id=f"pay-{uuid.uuid4().hex[:8]}",
            settlement_id=settlement.id,
            property_id=settlement.property_id,
            owner_id=settlement.owner_id,
            amount=settlement.net_payout,
            payment_method=payload.payment_method,
            reference_no=payload.reference_no or f"UTR-{uuid.uuid4().hex[:10].upper()}",
            paid_by=actor["id"],
            paid_at_ms=now_ms,
        )
        settlement.status = "paid"
        settlement.paid_at_ms = now_ms
        session.add(payout)

        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="OWNER_PAYOUT_RELEASED",
            entity_type="owner_payout",
            entity_id=payout.id,
            details={"amount": payout.amount, "settlement_id": settlement.id},
        )
        await session.commit()
        await session.refresh(settlement)
        await session.refresh(payout)
        return {"settlement": settlement.to_dict(), "payout": payout.to_dict()}

    @classmethod
    async def record_expense(
        cls, session: AsyncSession, *, payload: OperatingExpenseRequest, actor: Dict[str, Any]
    ) -> Dict[str, Any]:
        exp = OperatingExpenseModel(
            id=f"exp-{uuid.uuid4().hex[:8]}",
            property_id=payload.property_id,
            period_month=payload.period_month,
            category=payload.category,
            description=payload.description,
            amount=payload.amount,
            recorded_by=actor["id"],
            created_at_ms=_now_ms(),
        )
        session.add(exp)
        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="OPERATING_EXPENSE_RECORDED",
            entity_type="operating_expense",
            entity_id=exp.id,
            details={"amount": payload.amount, "category": payload.category},
        )
        await session.commit()
        await session.refresh(exp)
        return exp.to_dict()

    # ------------------------------------------------------------------
    # 5. PARKVIEW MONTHLY & PARKVIEW AUTOCARE
    # ------------------------------------------------------------------

    @classmethod
    async def subscribe_monthly(
        cls,
        session: AsyncSession,
        *,
        payload: SubscriptionCreateRequest,
        customer: Dict[str, Any],
    ) -> Dict[str, Any]:
        plan = await session.get(SubscriptionPlanModel, payload.plan_id)
        if not plan or not plan.active:
            raise HTTPException(status_code=404, detail="Subscription plan not found")
        prop = await session.get(PrivatePropertyModel, payload.property_id)
        if not prop or prop.status != "Active" or not prop.linked_location_id:
            raise HTTPException(status_code=404, detail="Active private property not found")

        # Find an unreserved available slot for exclusive monthly allocation
        active_subs = (
            await session.scalars(
                select(MonthlySubscriptionModel).where(
                    MonthlySubscriptionModel.property_id == prop.id,
                    MonthlySubscriptionModel.status == "active",
                )
            )
        ).all()
        already_reserved = {s.reserved_slot_id for s in active_subs}
        slots = (
            await session.scalars(
                select(ParkingSlotModel)
                .where(ParkingSlotModel.location_id == prop.linked_location_id)
                .order_by(ParkingSlotModel.row_idx, ParkingSlotModel.col_idx)
            )
        ).all()
        chosen = next(
            (
                s
                for s in slots
                if s.status == "available" and s.id not in already_reserved
            ),
            None,
        )
        if not chosen:
            raise HTTPException(
                status_code=409,
                detail="No slots available for dedicated monthly reservation at this property",
            )

        try:
            start_dt = datetime.strptime(payload.start_date, "%Y-%m-%d")
        except ValueError:
            start_dt = datetime.now(timezone.utc)
        end_dt = start_dt + timedelta(days=30 * plan.duration_months)

        now_ms = _now_ms()
        sub = MonthlySubscriptionModel(
            id=f"sub-{uuid.uuid4().hex[:8]}",
            plan_id=plan.id,
            property_id=prop.id,
            customer_user_id=customer["id"],
            reserved_slot_id=chosen.id,
            vehicle_reg=payload.vehicle_reg.strip().upper(),
            start_date=start_dt.strftime("%Y-%m-%d"),
            end_date=end_dt.strftime("%Y-%m-%d"),
            amount_paid=plan.price,
            status="active",
            auto_renew=payload.auto_renew,
            created_at_ms=now_ms,
        )
        session.add(sub)
        chosen.status = "held"

        # Record subscription occupancy for the start date
        session.add(
            OccupancyRecordModel(
                id=f"occ-{uuid.uuid4().hex[:8]}",
                property_id=prop.id,
                slot_id=chosen.id,
                record_date=start_dt.strftime("%Y-%m-%d"),
                source_type="subscription",
                source_id=sub.id,
                slot_day_fraction=1.0,
                billable=True,
                created_at_ms=now_ms,
            )
        )

        loc = await session.get(ParkingLocationModel, prop.linked_location_id)
        if loc:
            await BookingService._recompute_location_counts(session, loc)

        await record_audit_log(
            session,
            actor_user_id=customer["id"],
            actor_role=customer["role"],
            action="MONTHLY_SUBSCRIPTION_CREATED",
            entity_type="monthly_subscription",
            entity_id=sub.id,
            details={"property_id": prop.id, "reserved_slot_id": chosen.id, "price": plan.price},
        )
        await session.commit()
        await session.refresh(sub)
        await redis_layer.update_slot_status_cache(
            prop.linked_location_id, chosen.zone_id, chosen.id, "held", available_delta=-1
        )
        return sub.to_dict()

    @classmethod
    async def cancel_subscription(
        cls, session: AsyncSession, *, subscription_id: str, actor: Dict[str, Any]
    ) -> Dict[str, Any]:
        sub = await session.get(MonthlySubscriptionModel, subscription_id)
        if not sub:
            raise HTTPException(status_code=404, detail="Subscription not found")
        if (
            sub.customer_user_id != actor["id"]
            and actor["role"].lower() not in ("super_admin", "operations_manager")
        ):
            raise HTTPException(status_code=403, detail="Cannot cancel another user's subscription")
        sub.status = "cancelled"
        sub.auto_renew = False

        prop = await session.get(PrivatePropertyModel, sub.property_id)
        if prop and prop.linked_location_id:
            slot = await session.scalar(
                select(ParkingSlotModel).where(
                    ParkingSlotModel.location_id == prop.linked_location_id,
                    ParkingSlotModel.id == sub.reserved_slot_id,
                )
            )
            if slot and slot.status == "held":
                slot.status = "available"
                loc = await session.get(ParkingLocationModel, prop.linked_location_id)
                if loc:
                    await BookingService._recompute_location_counts(session, loc)
                await redis_layer.update_slot_status_cache(
                    prop.linked_location_id, slot.zone_id, slot.id, "available", available_delta=1
                )

        await session.commit()
        await session.refresh(sub)
        return sub.to_dict()

    @classmethod
    async def book_autocare(
        cls,
        session: AsyncSession,
        *,
        payload: AutoCareBookingCreateRequest,
        customer: Dict[str, Any],
    ) -> Dict[str, Any]:
        service = await session.get(AutoCareServiceModel, payload.service_id)
        if not service or not service.active:
            raise HTTPException(status_code=404, detail="AutoCare service package not found")
        prop = await session.get(PrivatePropertyModel, payload.property_id)
        if not prop or prop.status != "Active":
            raise HTTPException(status_code=404, detail="Active private property not found")

        provider = await session.scalar(
            select(AutoCareProviderModel).where(
                AutoCareProviderModel.active.is_(True),
                (AutoCareProviderModel.assigned_property_id == prop.id)
                | (AutoCareProviderModel.assigned_property_id.is_(None)),
            )
        )
        booking = AutoCareBookingModel(
            id=f"ac-{uuid.uuid4().hex[:8]}",
            service_id=service.id,
            property_id=prop.id,
            customer_user_id=customer["id"],
            subscription_id=payload.subscription_id,
            provider_id=provider.id if provider else None,
            vehicle_reg=payload.vehicle_reg.strip().upper(),
            scheduled_date=payload.scheduled_date,
            amount_paid=service.price,
            status="assigned" if provider else "pending",
            created_at_ms=_now_ms(),
        )
        session.add(booking)
        await record_audit_log(
            session,
            actor_user_id=customer["id"],
            actor_role=customer["role"],
            action="AUTOCARE_BOOKING_CREATED",
            entity_type="autocare_booking",
            entity_id=booking.id,
            details={"service_id": service.id, "amount": service.price},
        )
        await session.commit()
        await session.refresh(booking)
        return booking.to_dict()

    @classmethod
    async def update_autocare_status(
        cls,
        session: AsyncSession,
        *,
        booking_id: str,
        payload: AutoCareBookingStatusRequest,
        actor: Dict[str, Any],
    ) -> Dict[str, Any]:
        booking = await session.get(AutoCareBookingModel, booking_id)
        if not booking:
            raise HTTPException(status_code=404, detail="AutoCare booking not found")

        actor_role = canonical_role(str(actor.get("role", "")))
        if actor_role == "CUSTOMER":
            if booking.customer_user_id != actor["id"]:
                raise HTTPException(status_code=403, detail="Access denied to another customer's AutoCare booking")
            if booking.status != "completed" or payload.status != "completed" or payload.rating is None:
                raise HTTPException(status_code=409, detail="Customers may only rate completed AutoCare bookings")
            if booking.rating is not None:
                raise HTTPException(status_code=409, detail="This AutoCare booking has already been rated")
        elif actor_role == "AUTOCARE_PROVIDER":
            provider = await session.scalar(
                select(AutoCareProviderModel).where(
                    AutoCareProviderModel.user_id == actor["id"],
                    AutoCareProviderModel.active.is_(True),
                )
            )
            if not provider or booking.provider_id != provider.id:
                raise HTTPException(status_code=403, detail="This AutoCare booking is not assigned to your provider account")
            allowed_transitions = {
                "pending": {"in_progress"},
                "assigned": {"in_progress"},
                "in_progress": {"completed"},
            }
            if payload.status not in allowed_transitions.get(booking.status, set()):
                raise HTTPException(status_code=409, detail="Invalid AutoCare job status transition")
            if payload.provider_id and payload.provider_id != provider.id:
                raise HTTPException(status_code=403, detail="Providers cannot reassign AutoCare jobs")
        elif actor_role not in {"OPERATIONS_MANAGER", "SUPER_ADMIN"}:
            raise HTTPException(status_code=403, detail="This account cannot update AutoCare bookings")

        if payload.provider_id:
            provider = await session.get(AutoCareProviderModel, payload.provider_id)
            if not provider or not provider.active:
                raise HTTPException(status_code=404, detail="Active AutoCare provider not found")
        booking.status = payload.status
        if payload.provider_id:
            booking.provider_id = payload.provider_id
        if payload.rating is not None:
            booking.rating = payload.rating
        if payload.feedback is not None:
            booking.feedback = payload.feedback

        await record_audit_log(
            session,
            actor_user_id=actor["id"],
            actor_role=actor["role"],
            action="AUTOCARE_STATUS_UPDATED",
            entity_type="autocare_booking",
            entity_id=booking_id,
            details={"status": payload.status},
        )
        await session.commit()
        await session.refresh(booking)
        return booking.to_dict()

    # ------------------------------------------------------------------
    # 6. ADMIN OVERVIEW & FINANCIAL ANALYTICS (REAL DB RECORDS ONLY)
    # ------------------------------------------------------------------

    @classmethod
    async def get_admin_overview(cls, session: AsyncSession) -> Dict[str, Any]:
        props = (await session.scalars(select(PrivatePropertyModel))).all()
        active_props = [p for p in props if p.status == "Active"]
        pending_statuses = {
            "Submitted",
            "Under Review",
            "Inspection Scheduled",
            "More Information Required",
            "Agreement Pending",
            "Approved",
        }
        pending_props = [p for p in props if p.status in pending_statuses]

        linked_ids = [p.linked_location_id for p in active_props if p.linked_location_id]
        total_slots = 0
        available_slots = 0
        occupied_slots = 0
        if linked_ids:
            slot_rows = (
                await session.scalars(
                    select(ParkingSlotModel).where(
                        ParkingSlotModel.location_id.in_(linked_ids)
                    )
                )
            ).all()
            total_slots = len(slot_rows)
            available_slots = sum(1 for s in slot_rows if s.status == "available")
            occupied_slots = sum(1 for s in slot_rows if s.status in ("taken", "held"))

        private_bookings = (await session.scalars(select(PrivateBookingModel))).all()
        hourly_rev = sum(
            b.amount_paid
            for b in private_bookings
            if b.booking_mode == "hourly" and b.status != "cancelled"
        )
        daily_rev = sum(
            b.amount_paid
            for b in private_bookings
            if b.booking_mode == "daily" and b.status != "cancelled"
        )

        subs = (await session.scalars(select(MonthlySubscriptionModel))).all()
        sub_rev = sum(s.amount_paid for s in subs if s.status == "active")

        ac_bookings = (await session.scalars(select(AutoCareBookingModel))).all()
        autocare_rev = sum(a.amount_paid for a in ac_bookings if a.status != "cancelled")

        settlements = (await session.scalars(select(OwnerSettlementModel))).all()
        owner_comp = sum(s.net_payout for s in settlements)

        attendants = (await session.scalars(select(AttendantModel))).all()
        attendant_salaries = sum(a.monthly_salary for a in attendants if a.status == "active")

        expenses = (await session.scalars(select(OperatingExpenseModel))).all()
        other_expenses = sum(e.amount for e in expenses)

        total_parking_rev = hourly_rev + daily_rev + sub_rev
        net_operating_contribution = (
            total_parking_rev
            + autocare_rev
            - owner_comp
            - attendant_salaries
            - other_expenses
        )

        incidents = (
            await session.scalars(
                select(PropertyIncidentModel).order_by(
                    PropertyIncidentModel.created_at_ms.desc()
                )
            )
        ).all()
        audit_logs = (
            await session.scalars(
                select(PropertyAuditLogModel)
                .order_by(PropertyAuditLogModel.created_at_ms.desc())
                .limit(50)
            )
        ).all()
        payouts = (
            await session.scalars(
                select(OwnerPayoutModel).order_by(OwnerPayoutModel.paid_at_ms.desc())
            )
        ).all()
        agreements = (await session.scalars(select(PropertyAgreementModel))).all()

        return {
            "kpis": {
                "totalPrivateProperties": len(props),
                "pendingApplications": len(pending_props),
                "activeProperties": len(active_props),
                "totalSlots": total_slots,
                "occupiedSlots": occupied_slots,
                "availableSlots": available_slots,
                "hourlyParkingRevenue": hourly_rev,
                "dailyParkingRevenue": daily_rev,
                "monthlySubscriptionRevenue": sub_rev,
                "totalParkingRevenue": total_parking_rev,
                "autoCareRevenue": autocare_rev,
                "totalOwnerCompensation": owner_comp,
                "attendantOperatingExpenses": attendant_salaries,
                "otherOperatingExpenses": other_expenses,
                "netOperatingContribution": net_operating_contribution,
            },
            "bookings": [b.to_dict() for b in private_bookings],
            "subscriptions": [s.to_dict() for s in subs],
            "settlements": [s.to_dict() for s in settlements],
            "payouts": [p.to_dict() for p in payouts],
            "expenses": [e.to_dict() for e in expenses],
            "agreements": [a.to_dict() for a in agreements],
            "incidents": [i.to_dict() for i in incidents],
            "auditLogs": [a.to_dict() for a in audit_logs],
        }
