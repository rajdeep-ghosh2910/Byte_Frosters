from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import get_current_user, get_optional_user
from .db import get_db_session
from .private_models import (
    AutoCareBookingModel,
    AutoCareProviderModel,
    AutoCareServiceModel,
    MonthlySubscriptionModel,
    OwnerCompensationRateModel,
    OwnerPayoutModel,
    OwnerSettlementModel,
    ParkingSessionModel,
    PrivateBookingModel,
    PrivatePropertyModel,
    PropertyOwnerModel,
    SubscriptionPlanModel,
)
from .private_schemas import (
    AttendantAssignRequest,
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
    ParkingSessionExitRequest,
    PartnerSupportRequest,
    PrivateBookingCancelRequest,
    PrivateBookingCreateRequest,
    PropertyApplyRequest,
    PropertyInspectionRequest,
    PropertyStatusUpdateRequest,
    SettlementCalculateRequest,
    SettlementPayRequest,
    SubscriptionCreateRequest,
    SubscriptionPlanCreateRequest,
)
from .rbac import canonical_role, record_audit_log, require_roles
from .services.private_network_service import PrivateNetworkService

router = APIRouter(tags=["ParkView Private Parking Network"])


# ---------------------------------------------------------------------------
# 1. PROPERTY PARTNER ONBOARDING & VERIFICATION
# ---------------------------------------------------------------------------


@router.post("/api/private-properties/apply")
async def apply_private_property(
    payload: PropertyApplyRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_user),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return await PrivateNetworkService.apply_property(
        session, payload=payload, applicant_user=user
    )


@router.get("/api/private-properties/my-properties")
async def my_private_properties(
    user: Dict[str, Any] = Depends(
        require_roles("PROPERTY_OWNER", "OPERATIONS_MANAGER", "FINANCE_MANAGER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {"properties": await PrivateNetworkService.list_my_properties(session, user)}


@router.get("/api/private-properties")
async def list_private_properties(
    status: Optional[str] = Query(default=None),
    user: Dict[str, Any] = Depends(
        require_roles("OPERATIONS_MANAGER", "FINANCE_MANAGER", "PARKING_ATTENDANT")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "properties": await PrivateNetworkService.list_all_properties(
            session, status_filter=status
        )
    }


@router.get("/api/private-properties/{property_id}")
async def get_private_property(
    property_id: str,
    user: Dict[str, Any] = Depends(
        require_roles(
            "PROPERTY_OWNER",
            "OPERATIONS_MANAGER",
            "FINANCE_MANAGER",
            "PARKING_ATTENDANT",
        )
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return await PrivateNetworkService.get_property_detail(session, property_id, user)


@router.patch("/api/private-properties/{property_id}/status")
async def update_private_property_status(
    property_id: str,
    payload: PropertyStatusUpdateRequest,
    user: Dict[str, Any] = Depends(require_roles("OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return await PrivateNetworkService.update_property_status(
        session, property_id=property_id, payload=payload, actor=user
    )


@router.post("/api/private-properties/{property_id}/documents")
async def upload_property_documents(
    property_id: str,
    documents: List[DocumentUploadItem],
    user: Dict[str, Any] = Depends(
        require_roles("PROPERTY_OWNER", "OPERATIONS_MANAGER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    created = await PrivateNetworkService.add_documents(
        session, property_id=property_id, docs=documents, actor=user
    )
    return {"documents": created}


@router.post("/api/private-properties/{property_id}/inspection")
async def inspect_private_property(
    property_id: str,
    payload: PropertyInspectionRequest,
    user: Dict[str, Any] = Depends(require_roles("OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return await PrivateNetworkService.record_inspection(
        session, property_id=property_id, payload=payload, inspector=user
    )


@router.post("/api/private-properties/support-request")
async def raise_partner_support(
    payload: PartnerSupportRequest,
    user: Dict[str, Any] = Depends(require_roles("PROPERTY_OWNER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    inc = await PrivateNetworkService.report_incident(
        session,
        session_id=None,
        payload=IncidentReportRequest(
            property_id=payload.property_id,
            severity="low",
            category=payload.category,
            description=payload.description,
        ),
        actor=user,
    )
    return {"request": inc}


# ---------------------------------------------------------------------------
# 2. CUSTOMER SEARCH & PRIVATE PARKING BOOKINGS
# ---------------------------------------------------------------------------


@router.get("/api/private-parking/search")
async def search_private_parking(
    q: Optional[str] = Query(default=None),
    vehicle_type: Optional[str] = Query(default=None),
    covered: Optional[bool] = Query(default=None),
    security: Optional[bool] = Query(default=None),
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "properties": await PrivateNetworkService.search_private_parking(
            session,
            q=q,
            vehicle_type=vehicle_type,
            covered=covered,
            security=security,
            lat=lat,
            lng=lng,
        )
    }


@router.get("/api/private-parking/{property_id}/availability")
async def private_property_availability(
    property_id: str, session: AsyncSession = Depends(get_db_session)
) -> Dict[str, Any]:
    return await PrivateNetworkService.get_property_availability(session, property_id)


@router.post("/api/private-parking/bookings")
async def create_private_booking(
    payload: PrivateBookingCreateRequest,
    user: Dict[str, Any] = Depends(
        require_roles("CUSTOMER", "OPERATIONS_MANAGER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    booking = await PrivateNetworkService.create_private_booking(
        session, payload=payload, customer=user
    )
    return {"booking": booking}


@router.get("/api/private-parking/bookings/my")
async def my_private_bookings(
    user: Dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await session.scalars(
            select(PrivateBookingModel)
            .where(PrivateBookingModel.customer_user_id == user["id"])
            .order_by(PrivateBookingModel.created_at_ms.desc())
        )
    ).all()
    return {"bookings": [r.to_dict() for r in rows]}


@router.get("/api/private-parking/bookings/{booking_id}")
async def get_private_booking(
    booking_id: str,
    user: Dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    booking = await session.get(PrivateBookingModel, booking_id)
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    canon = canonical_role(user["role"])
    if (
        booking.customer_user_id != user["id"]
        and canon not in ("SUPER_ADMIN", "OPERATIONS_MANAGER", "PARKING_ATTENDANT")
    ):
        raise HTTPException(status_code=403, detail="Not authorized to view this booking")
    return {"booking": booking.to_dict()}


@router.post("/api/private-parking/bookings/{booking_id}/cancel")
async def cancel_private_booking(
    booking_id: str,
    payload: PrivateBookingCancelRequest,
    user: Dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    booking = await PrivateNetworkService.cancel_private_booking(
        session,
        booking_id=booking_id,
        actor=user,
        reason=payload.reason or "Cancelled by customer",
    )
    return {"booking": booking}


# ---------------------------------------------------------------------------
# 3. ATTENDANTS & VEHICLE ENTRY/EXIT SESSIONS
# ---------------------------------------------------------------------------


@router.post("/api/attendants")
async def create_attendant(
    payload: AttendantCreateRequest,
    user: Dict[str, Any] = Depends(require_roles("OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "attendant": await PrivateNetworkService.register_attendant(
            session, payload=payload, actor=user
        )
    }


@router.get("/api/attendants")
async def list_attendants(
    user: Dict[str, Any] = Depends(
        require_roles("OPERATIONS_MANAGER", "PARKING_ATTENDANT", "FINANCE_MANAGER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {"attendants": await PrivateNetworkService.list_attendants(session)}


@router.post("/api/attendants/{attendant_id}/assign")
async def assign_attendant(
    attendant_id: str,
    payload: AttendantAssignRequest,
    user: Dict[str, Any] = Depends(require_roles("OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "attendant": await PrivateNetworkService.assign_attendant(
            session,
            attendant_id=attendant_id,
            property_id=payload.property_id,
            actor=user,
        )
    }


@router.post("/api/attendants/{attendant_id}/shifts")
async def create_attendant_shift(
    attendant_id: str,
    payload: AttendantShiftCreateRequest,
    user: Dict[str, Any] = Depends(require_roles("OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "shift": await PrivateNetworkService.create_shift(
            session, attendant_id=attendant_id, payload=payload, actor=user
        )
    }


@router.get("/api/parking-sessions")
async def list_parking_sessions(
    property_id: Optional[str] = Query(default=None),
    user: Dict[str, Any] = Depends(
        require_roles("PARKING_ATTENDANT", "OPERATIONS_MANAGER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    stmt = select(ParkingSessionModel).order_by(ParkingSessionModel.entry_time_ms.desc())
    if property_id:
        stmt = stmt.where(ParkingSessionModel.property_id == property_id)
    rows = (await session.scalars(stmt)).all()
    return {"sessions": [r.to_dict() for r in rows]}


@router.post("/api/parking-sessions/entry")
async def log_parking_entry(
    payload: ParkingSessionEntryRequest,
    user: Dict[str, Any] = Depends(
        require_roles("PARKING_ATTENDANT", "OPERATIONS_MANAGER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "session": await PrivateNetworkService.record_entry(
            session, payload=payload, attendant=user
        )
    }


@router.post("/api/parking-sessions/exit")
async def log_parking_exit(
    payload: ParkingSessionExitRequest,
    user: Dict[str, Any] = Depends(
        require_roles("PARKING_ATTENDANT", "OPERATIONS_MANAGER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "session": await PrivateNetworkService.record_exit(
            session, session_id=payload.session_id, notes=payload.notes, attendant=user
        )
    }


@router.post("/api/parking-sessions/{session_id}/incidents")
async def log_session_incident(
    session_id: str,
    payload: IncidentReportRequest,
    user: Dict[str, Any] = Depends(
        require_roles("PARKING_ATTENDANT", "OPERATIONS_MANAGER", "PROPERTY_OWNER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "incident": await PrivateNetworkService.report_incident(
            session, session_id=session_id, payload=payload, actor=user
        )
    }


# ---------------------------------------------------------------------------
# 4. OWNER COMPENSATION, SETTLEMENTS & OPERATING EXPENSES
# ---------------------------------------------------------------------------


@router.get("/api/owner-compensation/rates")
async def list_compensation_rates(
    property_id: Optional[str] = Query(default=None),
    user: Dict[str, Any] = Depends(
        require_roles("FINANCE_MANAGER", "OPERATIONS_MANAGER", "PROPERTY_OWNER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    stmt = select(OwnerCompensationRateModel).order_by(
        OwnerCompensationRateModel.created_at_ms.desc()
    )
    if property_id:
        stmt = stmt.where(OwnerCompensationRateModel.property_id == property_id)
    rows = (await session.scalars(stmt)).all()
    return {"rates": [r.to_dict() for r in rows]}


@router.post("/api/owner-compensation/rates")
async def set_compensation_rate(
    payload: CompensationRateRequest,
    user: Dict[str, Any] = Depends(require_roles("FINANCE_MANAGER", "OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rate = await PrivateNetworkService.configure_compensation_rate(
        session, payload=payload, actor=user
    )
    return {"rate": rate}


@router.get("/api/owner-payouts")
async def list_owner_payouts(
    property_id: Optional[str] = Query(default=None),
    user: Dict[str, Any] = Depends(
        require_roles("FINANCE_MANAGER", "OPERATIONS_MANAGER", "PROPERTY_OWNER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    canon = canonical_role(user["role"])
    if canon == "PROPERTY_OWNER":
        owner = await session.scalar(
            select(PropertyOwnerModel).where(
                (PropertyOwnerModel.user_id == user["id"])
                | (PropertyOwnerModel.email == user["identifier"].lower())
            )
        )
        if not owner:
            return {"settlements": [], "payouts": []}
        s_stmt = select(OwnerSettlementModel).where(OwnerSettlementModel.owner_id == owner.id)
        p_stmt = select(OwnerPayoutModel).where(OwnerPayoutModel.owner_id == owner.id)
    else:
        s_stmt = select(OwnerSettlementModel)
        p_stmt = select(OwnerPayoutModel)

    if property_id:
        s_stmt = s_stmt.where(OwnerSettlementModel.property_id == property_id)
        p_stmt = p_stmt.where(OwnerPayoutModel.property_id == property_id)

    settlements = (
        await session.scalars(s_stmt.order_by(OwnerSettlementModel.created_at_ms.desc()))
    ).all()
    payouts = (
        await session.scalars(p_stmt.order_by(OwnerPayoutModel.paid_at_ms.desc()))
    ).all()
    return {
        "settlements": [s.to_dict() for s in settlements],
        "payouts": [p.to_dict() for p in payouts],
    }


@router.post("/api/owner-settlements/calculate")
async def calculate_owner_settlement(
    payload: SettlementCalculateRequest,
    user: Dict[str, Any] = Depends(require_roles("FINANCE_MANAGER", "OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "settlement": await PrivateNetworkService.calculate_settlement(
            session, payload=payload, actor=user
        )
    }


@router.post("/api/owner-settlements/{settlement_id}/approve")
async def approve_owner_settlement(
    settlement_id: str,
    user: Dict[str, Any] = Depends(require_roles("FINANCE_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "settlement": await PrivateNetworkService.approve_settlement(
            session, settlement_id=settlement_id, actor=user
        )
    }


@router.post("/api/owner-settlements/{settlement_id}/pay")
async def pay_owner_settlement(
    settlement_id: str,
    payload: SettlementPayRequest,
    user: Dict[str, Any] = Depends(require_roles("FINANCE_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return await PrivateNetworkService.pay_settlement(
        session, settlement_id=settlement_id, payload=payload, actor=user
    )


@router.post("/api/private-network/expenses")
async def record_operating_expense(
    payload: OperatingExpenseRequest,
    user: Dict[str, Any] = Depends(require_roles("FINANCE_MANAGER", "OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "expense": await PrivateNetworkService.record_expense(
            session, payload=payload, actor=user
        )
    }


# ---------------------------------------------------------------------------
# 5. PARKVIEW MONTHLY SUBSCRIPTIONS
# ---------------------------------------------------------------------------


@router.get("/api/monthly-parking/plans")
async def list_monthly_plans(
    property_id: Optional[str] = Query(default=None),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    stmt = select(SubscriptionPlanModel).where(SubscriptionPlanModel.active.is_(True))
    if property_id:
        stmt = stmt.where(
            (SubscriptionPlanModel.property_id == property_id)
            | (SubscriptionPlanModel.property_id.is_(None))
        )
    rows = (await session.scalars(stmt)).all()
    return {"plans": [r.to_dict() for r in rows]}


@router.post("/api/monthly-parking/plans")
async def create_monthly_plan(
    payload: SubscriptionPlanCreateRequest,
    user: Dict[str, Any] = Depends(require_roles("OPERATIONS_MANAGER", "FINANCE_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    plan = SubscriptionPlanModel(
        id=f"plan-{uuid.uuid4().hex[:8]}",
        property_id=payload.property_id,
        name=payload.name,
        duration_months=payload.duration_months,
        price=payload.price,
        vehicle_type=payload.vehicle_type,
        active=True,
    )
    session.add(plan)
    await session.commit()
    await session.refresh(plan)
    return {"plan": plan.to_dict()}


@router.post("/api/monthly-parking/subscriptions")
async def create_monthly_subscription(
    payload: SubscriptionCreateRequest,
    user: Dict[str, Any] = Depends(require_roles("CUSTOMER", "OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "subscription": await PrivateNetworkService.subscribe_monthly(
            session, payload=payload, customer=user
        )
    }


@router.get("/api/monthly-parking/subscriptions/my")
async def list_my_subscriptions(
    user: Dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await session.scalars(
            select(MonthlySubscriptionModel)
            .where(MonthlySubscriptionModel.customer_user_id == user["id"])
            .order_by(MonthlySubscriptionModel.created_at_ms.desc())
        )
    ).all()
    return {"subscriptions": [r.to_dict() for r in rows]}


@router.post("/api/monthly-parking/subscriptions/{subscription_id}/cancel")
async def cancel_monthly_subscription(
    subscription_id: str,
    user: Dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "subscription": await PrivateNetworkService.cancel_subscription(
            session, subscription_id=subscription_id, actor=user
        )
    }


@router.post("/api/monthly-parking/subscriptions/{subscription_id}/renew")
async def renew_monthly_subscription(
    subscription_id: str,
    user: Dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    sub = await session.get(MonthlySubscriptionModel, subscription_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")
    sub.status = "active"
    sub.auto_renew = True
    await record_audit_log(
        session,
        actor_user_id=user["id"],
        actor_role=user["role"],
        action="MONTHLY_SUBSCRIPTION_RENEWED",
        entity_type="monthly_subscription",
        entity_id=subscription_id,
    )
    await session.commit()
    await session.refresh(sub)
    return {"subscription": sub.to_dict()}


# ---------------------------------------------------------------------------
# 6. PARKVIEW AUTOCARE SERVICES
# ---------------------------------------------------------------------------


@router.get("/api/autocare/services")
async def list_autocare_services(
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await session.scalars(
            select(AutoCareServiceModel).where(AutoCareServiceModel.active.is_(True))
        )
    ).all()
    return {"services": [r.to_dict() for r in rows]}


@router.post("/api/autocare/services")
async def create_autocare_service(
    payload: AutoCareServiceCreateRequest,
    user: Dict[str, Any] = Depends(require_roles("OPERATIONS_MANAGER", "FINANCE_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    svc = AutoCareServiceModel(
        id=f"ac-{uuid.uuid4().hex[:8]}",
        tier=payload.tier,
        name=payload.name,
        description=payload.description,
        washes_per_month=payload.washes_per_month,
        interior_cleans_per_month=payload.interior_cleans_per_month,
        price=payload.price,
        active=True,
    )
    session.add(svc)
    await session.commit()
    await session.refresh(svc)
    return {"service": svc.to_dict()}


@router.get("/api/autocare/providers")
async def list_autocare_providers(
    user: Dict[str, Any] = Depends(
        require_roles("OPERATIONS_MANAGER", "AUTOCARE_PROVIDER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (await session.scalars(select(AutoCareProviderModel))).all()
    return {"providers": [r.to_dict() for r in rows]}


@router.post("/api/autocare/providers")
async def create_autocare_provider(
    payload: AutoCareProviderCreateRequest,
    user: Dict[str, Any] = Depends(require_roles("OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    prov = AutoCareProviderModel(
        id=f"prov-{uuid.uuid4().hex[:8]}",
        full_name=payload.full_name.strip(),
        mobile=payload.mobile.strip(),
        assigned_property_id=payload.assigned_property_id,
        verified=True,
        rating=5.0,
        active=True,
    )
    session.add(prov)
    await session.commit()
    await session.refresh(prov)
    return {"provider": prov.to_dict()}


@router.post("/api/autocare/bookings")
async def create_autocare_booking(
    payload: AutoCareBookingCreateRequest,
    user: Dict[str, Any] = Depends(require_roles("CUSTOMER", "OPERATIONS_MANAGER")),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "booking": await PrivateNetworkService.book_autocare(
            session, payload=payload, customer=user
        )
    }


@router.get("/api/autocare/bookings")
async def list_autocare_bookings(
    user: Dict[str, Any] = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    canon = canonical_role(user["role"])
    stmt = select(AutoCareBookingModel).order_by(AutoCareBookingModel.created_at_ms.desc())
    if canon == "CUSTOMER":
        stmt = stmt.where(AutoCareBookingModel.customer_user_id == user["id"])
    rows = (await session.scalars(stmt)).all()
    return {"bookings": [r.to_dict() for r in rows]}


@router.patch("/api/autocare/bookings/{booking_id}/status")
async def update_autocare_booking_status(
    booking_id: str,
    payload: AutoCareBookingStatusRequest,
    user: Dict[str, Any] = Depends(
        require_roles("AUTOCARE_PROVIDER", "OPERATIONS_MANAGER", "CUSTOMER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return {
        "booking": await PrivateNetworkService.update_autocare_status(
            session, booking_id=booking_id, payload=payload, actor=user
        )
    }


# ---------------------------------------------------------------------------
# 7. ADMIN PRIVATE PARKING NETWORK OVERVIEW
# ---------------------------------------------------------------------------


@router.get("/api/private-network/admin/overview")
async def private_network_admin_overview(
    user: Dict[str, Any] = Depends(
        require_roles("OPERATIONS_MANAGER", "FINANCE_MANAGER")
    ),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return await PrivateNetworkService.get_admin_overview(session)
