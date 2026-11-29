from __future__ import annotations

import uuid
from datetime import date, datetime, time, timezone
from typing import Any, Dict, Iterable, List, Optional

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db_models import BookingModel
from ..private_models import (
    ConcertCoordinationPaymentModel,
    ConcertModel,
    ConcertProviderAllocationModel,
    ConcertWorkflowRequestModel,
    OwnerSettlementModel,
    PrivatePropertyModel,
)

COORDINATION_FEE_PER_SPACE = 10
ACTIVE_CONCERT_STATUSES = ("pending_allocation", "awaiting_payment", "active")


def _now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


def _format_time(value: time) -> str:
    return value.strftime("%H:%M")


def _payment_dict(payment: ConcertCoordinationPaymentModel) -> Dict[str, Any]:
    return {
        "id": payment.id,
        "concertId": payment.concert_id,
        "confirmedCapacity": payment.confirmed_capacity,
        "coordinationFeePerSpace": payment.fee_per_space,
        "coordinationFeeTotal": payment.coordination_fee_total,
        "totalPayable": payment.total_amount,
        "paymentMethod": payment.payment_method,
        "status": payment.status,
        "transactionId": payment.transaction_id,
        "gateway": payment.gateway,
        "refundedAmount": payment.refunded_amount,
        "createdAt": payment.created_at_ms,
    }


def _request_dict(request: ConcertWorkflowRequestModel) -> Dict[str, Any]:
    return {
        "id": request.id,
        "concertId": request.concert_id,
        "type": request.request_type,
        "additionalCapacity": request.additional_capacity,
        "reason": request.reason,
        "status": request.status,
        "reviewNotes": request.review_notes,
        "createdAt": request.created_at_ms,
    }


class MockCoordinationPaymentGateway:
    """Local sandbox adapter; replace with a verified payment-provider adapter in production."""

    name = "mock_sandbox"

    @staticmethod
    def charge(amount: int, method: str) -> Dict[str, str]:
        if amount <= 0 or method not in ("upi", "card", "netbanking"):
            return {"status": "failed", "transaction_id": ""}
        return {
            "status": "paid",
            "transaction_id": f"PV-SBX-{uuid.uuid4().hex[:16].upper()}",
        }

    @staticmethod
    def refund(amount: int) -> bool:
        return amount > 0


class ConcertService:
    @staticmethod
    async def _net_coordination_paid(
        session: AsyncSession, concert_id: str
    ) -> int:
        payments = (
            await session.scalars(
                select(ConcertCoordinationPaymentModel).where(
                    ConcertCoordinationPaymentModel.concert_id == concert_id,
                    ConcertCoordinationPaymentModel.status.in_(
                        ("paid", "partially_refunded", "refunded")
                    ),
                )
            )
        ).all()
        return sum(
            max(0, payment.total_amount - payment.refunded_amount)
            for payment in payments
        )

    @staticmethod
    async def _owned_concert(
        session: AsyncSession, concert_id: str, organizer_id: str
    ) -> ConcertModel:
        concert = await session.get(ConcertModel, concert_id)
        if not concert:
            raise HTTPException(status_code=404, detail="Concert not found")
        if concert.organizer_id != organizer_id:
            raise HTTPException(status_code=404, detail="Concert not found")
        return concert

    @staticmethod
    async def _allocation_payloads(
        session: AsyncSession, concert_ids: Iterable[str]
    ) -> Dict[str, List[Dict[str, Any]]]:
        ids = list(concert_ids)
        if not ids:
            return {}
        rows = (
            await session.execute(
                select(ConcertProviderAllocationModel, PrivatePropertyModel)
                .join(
                    PrivatePropertyModel,
                    ConcertProviderAllocationModel.provider_id == PrivatePropertyModel.id,
                )
                .where(
                    ConcertProviderAllocationModel.concert_id.in_(ids),
                    ConcertProviderAllocationModel.status == "confirmed",
                )
                .order_by(PrivatePropertyModel.property_name)
            )
        ).all()
        allocations: Dict[str, List[Dict[str, Any]]] = {}
        for allocation, provider in rows:
            allocations.setdefault(allocation.concert_id, []).append(
                {
                    "id": allocation.id,
                    "providerId": provider.id,
                    "providerName": provider.property_name,
                    "locationId": provider.linked_location_id,
                    "address": provider.full_address,
                    "confirmedCapacity": allocation.confirmed_capacity,
                    "status": allocation.status,
                }
            )
        return allocations

    @classmethod
    async def _concert_payload(
        cls, session: AsyncSession, concert: ConcertModel
    ) -> Dict[str, Any]:
        allocations = await cls._allocation_payloads(session, [concert.id])
        latest_payment = await session.scalar(
            select(ConcertCoordinationPaymentModel)
            .where(ConcertCoordinationPaymentModel.concert_id == concert.id)
            .order_by(ConcertCoordinationPaymentModel.created_at_ms.desc())
            .limit(1)
        )
        requests = (
            await session.scalars(
                select(ConcertWorkflowRequestModel)
                .where(ConcertWorkflowRequestModel.concert_id == concert.id)
                .order_by(ConcertWorkflowRequestModel.created_at_ms.desc())
            )
        ).all()
        net_paid = await cls._net_coordination_paid(session, concert.id)
        total_fee = (
            concert.confirmed_capacity * concert.coordination_fee_per_space
        )
        return {
            "id": concert.id,
            "organizerId": concert.organizer_id,
            "name": concert.name,
            "description": concert.description,
            "venue": concert.venue,
            "venueAddress": concert.venue_address,
            "eventDate": concert.event_date,
            "startTime": concert.start_time,
            "endTime": concert.end_time,
            "expectedAudience": concert.expected_audience,
            "requestedCapacity": concert.requested_capacity,
            "confirmedCapacity": concert.confirmed_capacity,
            "coordinationFeePerSpace": concert.coordination_fee_per_space,
            "estimatedCoordinationFee": concert.estimated_coordination_fee,
            "finalCoordinationFee": concert.final_coordination_fee,
            "coordinationAmountDue": (
                0
                if concert.status in ("cancelled", "completed")
                else max(0, total_fee - net_paid)
            ),
            "coordinationPaidAmount": net_paid,
            "organiserPaymentStatus": concert.organiser_payment_status,
            "status": concert.status,
            "approvalNotes": concert.approval_notes,
            "reviewedBy": concert.reviewed_by,
            "allocations": allocations.get(concert.id, []),
            "latestPayment": _payment_dict(latest_payment) if latest_payment else None,
            "requests": [_request_dict(row) for row in requests],
            "createdAt": concert.created_at_ms,
            "updatedAt": concert.updated_at_ms,
        }

    @classmethod
    async def list_concerts(
        cls, session: AsyncSession, organizer_id: str
    ) -> List[Dict[str, Any]]:
        rows = (
            await session.scalars(
                select(ConcertModel)
                .where(ConcertModel.organizer_id == organizer_id)
                .order_by(ConcertModel.event_date.desc(), ConcertModel.created_at_ms.desc())
            )
        ).all()
        return [await cls._concert_payload(session, concert) for concert in rows]

    @classmethod
    async def get_concert(
        cls, session: AsyncSession, concert_id: str, organizer_id: str
    ) -> Dict[str, Any]:
        concert = await cls._owned_concert(session, concert_id, organizer_id)
        return await cls._concert_payload(session, concert)

    @classmethod
    async def create_concert(
        cls, session: AsyncSession, organizer_id: str, payload: Any
    ) -> Dict[str, Any]:
        if payload.event_date < date.today():
            raise HTTPException(status_code=422, detail="Event date cannot be in the past")
        now = _now_ms()
        concert = ConcertModel(
            id=f"CON-{uuid.uuid4().hex[:12].upper()}",
            organizer_id=organizer_id,
            name=payload.name.strip(),
            description=payload.description.strip(),
            venue=payload.venue.strip(),
            venue_address=payload.venue_address.strip(),
            event_date=payload.event_date.isoformat(),
            start_time=_format_time(payload.start_time),
            end_time=_format_time(payload.end_time),
            expected_audience=payload.expected_audience,
            requested_capacity=payload.requested_capacity,
            confirmed_capacity=0,
            coordination_fee_per_space=COORDINATION_FEE_PER_SPACE,
            estimated_coordination_fee=payload.requested_capacity
            * COORDINATION_FEE_PER_SPACE,
            final_coordination_fee=0,
            organiser_payment_status="pending",
            status="draft",
            created_at_ms=now,
            updated_at_ms=now,
        )
        session.add(concert)
        await session.commit()
        return await cls._concert_payload(session, concert)

    @classmethod
    async def update_concert(
        cls,
        session: AsyncSession,
        concert_id: str,
        organizer_id: str,
        payload: Any,
    ) -> Dict[str, Any]:
        concert = await cls._owned_concert(session, concert_id, organizer_id)
        if concert.status not in ("draft", "pending_approval"):
            raise HTTPException(
                status_code=409,
                detail="Concert details can only be edited before allocation is confirmed",
            )
        values = payload.model_dump(exclude_unset=True)
        if "event_date" in values:
            if values["event_date"] < date.today():
                raise HTTPException(status_code=422, detail="Event date cannot be in the past")
            concert.event_date = values.pop("event_date").isoformat()
        if "start_time" in values:
            concert.start_time = _format_time(values.pop("start_time"))
        if "end_time" in values:
            concert.end_time = _format_time(values.pop("end_time"))
        if "requested_capacity" in values:
            concert.requested_capacity = values["requested_capacity"]
            concert.estimated_coordination_fee = (
                concert.requested_capacity * concert.coordination_fee_per_space
            )
        for key, value in values.items():
            setattr(concert, key, value.strip() if isinstance(value, str) else value)
        concert.updated_at_ms = _now_ms()
        await session.commit()
        return await cls._concert_payload(session, concert)

    @classmethod
    async def submit_for_approval(
        cls, session: AsyncSession, concert_id: str, organizer_id: str
    ) -> Dict[str, Any]:
        concert = await cls._owned_concert(session, concert_id, organizer_id)
        if concert.status != "draft":
            raise HTTPException(status_code=409, detail="Only draft concerts can be submitted")
        concert.status = "pending_approval"
        concert.approval_notes = ""
        concert.updated_at_ms = _now_ms()
        await session.commit()
        return await cls._concert_payload(session, concert)

    @classmethod
    async def review_concert(
        cls,
        session: AsyncSession,
        concert_id: str,
        *,
        approved: bool,
        notes: str,
        reviewer_id: str,
    ) -> Dict[str, Any]:
        concert = await session.get(ConcertModel, concert_id)
        if not concert:
            raise HTTPException(status_code=404, detail="Concert not found")
        if concert.status != "pending_approval":
            raise HTTPException(status_code=409, detail="Concert is not awaiting approval")
        concert.status = "pending_allocation" if approved else "draft"
        concert.approval_notes = notes.strip()
        concert.reviewed_by = reviewer_id
        concert.updated_at_ms = _now_ms()
        await session.commit()
        return await cls._concert_payload(session, concert)

    @classmethod
    async def allocate_providers(
        cls,
        session: AsyncSession,
        concert_id: str,
        allocations_input: List[Any],
        assigned_by: str,
    ) -> Dict[str, Any]:
        concert = await session.get(ConcertModel, concert_id)
        if not concert:
            raise HTTPException(status_code=404, detail="Concert not found")
        if concert.status != "pending_allocation":
            raise HTTPException(status_code=409, detail="Concert is not awaiting allocation")
        if len({item.provider_id for item in allocations_input}) != len(allocations_input):
            raise HTTPException(status_code=422, detail="A provider can only be allocated once")

        total_capacity = sum(item.confirmed_capacity for item in allocations_input)
        if total_capacity > concert.requested_capacity:
            raise HTTPException(
                status_code=422,
                detail="Confirmed capacity cannot exceed the organizer's request",
            )

        provider_ids = [item.provider_id for item in allocations_input]
        providers = (
            await session.scalars(
                select(PrivatePropertyModel).where(
                    PrivatePropertyModel.id.in_(provider_ids),
                    PrivatePropertyModel.status == "Active",
                ).order_by(PrivatePropertyModel.id).with_for_update()
            )
        ).all()
        provider_map = {provider.id: provider for provider in providers}
        if len(provider_map) != len(provider_ids):
            raise HTTPException(
                status_code=422,
                detail="Each allocation must reference an active parking provider",
            )

        for item in allocations_input:
            provider = provider_map[item.provider_id]
            verified_capacity = provider.verified_capacity or 0
            if not provider.linked_location_id or item.confirmed_capacity > verified_capacity:
                raise HTTPException(
                    status_code=422,
                    detail=f"Requested allocation exceeds verified capacity for {provider.property_name}",
                )
            existing_capacity = await session.scalar(
                select(func.coalesce(func.sum(ConcertProviderAllocationModel.confirmed_capacity), 0))
                .join(
                    ConcertModel,
                    ConcertProviderAllocationModel.concert_id == ConcertModel.id,
                )
                .where(
                    ConcertProviderAllocationModel.provider_id == provider.id,
                    ConcertProviderAllocationModel.status == "confirmed",
                    ConcertModel.event_date == concert.event_date,
                    ConcertModel.status.in_(ACTIVE_CONCERT_STATUSES),
                    ConcertModel.id != concert.id,
                )
            )
            reserved = int(existing_capacity or 0)
            if reserved + item.confirmed_capacity > verified_capacity:
                raise HTTPException(
                    status_code=409,
                    detail=f"Provider capacity is already reserved for another event on {concert.event_date}",
                )

        old_rows = (
            await session.scalars(
                select(ConcertProviderAllocationModel).where(
                    ConcertProviderAllocationModel.concert_id == concert.id
                )
            )
        ).all()
        for row in old_rows:
            await session.delete(row)
        await session.flush()

        now = _now_ms()
        for item in allocations_input:
            session.add(
                ConcertProviderAllocationModel(
                    id=f"CPA-{uuid.uuid4().hex[:12].upper()}",
                    concert_id=concert.id,
                    provider_id=item.provider_id,
                    confirmed_capacity=item.confirmed_capacity,
                    status="confirmed",
                    assigned_by=assigned_by,
                    created_at_ms=now,
                )
            )

        concert.confirmed_capacity = total_capacity
        concert.final_coordination_fee = total_capacity * concert.coordination_fee_per_space
        amount_due = max(
            0,
            concert.final_coordination_fee
            - await ConcertService._net_coordination_paid(session, concert.id),
        )
        concert.status = (
            "awaiting_payment"
            if total_capacity >= concert.requested_capacity and amount_due > 0
            else "active"
            if total_capacity >= concert.requested_capacity
            else "pending_allocation"
        )
        concert.organiser_payment_status = "pending" if amount_due else "paid"
        concert.updated_at_ms = now
        await session.commit()
        return await cls._concert_payload(session, concert)

    @classmethod
    async def initiate_payment(
        cls,
        session: AsyncSession,
        concert_id: str,
        organizer_id: str,
        payment_method: str,
    ) -> Dict[str, Any]:
        concert = await cls._owned_concert(session, concert_id, organizer_id)
        if concert.confirmed_capacity < concert.requested_capacity:
            raise HTTPException(
                status_code=409,
                detail="Concert cannot be activated until the full requested capacity is confirmed",
            )
        if concert.status != "awaiting_payment":
            raise HTTPException(
                status_code=409,
                detail="Coordination payment is available only after capacity confirmation",
            )

        fee_total = concert.confirmed_capacity * concert.coordination_fee_per_space
        amount = max(
            0,
            fee_total - await cls._net_coordination_paid(session, concert.id),
        )
        if amount <= 0:
            raise HTTPException(status_code=409, detail="No coordination fee is due")

        now = _now_ms()
        payment = ConcertCoordinationPaymentModel(
            id=f"CPAY-{uuid.uuid4().hex[:12].upper()}",
            concert_id=concert.id,
            organizer_id=organizer_id,
            confirmed_capacity=concert.confirmed_capacity,
            fee_per_space=concert.coordination_fee_per_space,
            coordination_fee_total=fee_total,
            total_amount=amount,
            payment_method=payment_method,
            status="pending",
            gateway=MockCoordinationPaymentGateway.name,
            created_at_ms=now,
            updated_at_ms=now,
        )
        session.add(payment)
        result = MockCoordinationPaymentGateway.charge(amount, payment_method)
        payment.status = result["status"]
        payment.transaction_id = result["transaction_id"] or None
        payment.updated_at_ms = _now_ms()
        concert.organiser_payment_status = payment.status
        if payment.status == "paid":
            concert.status = "active"
        concert.updated_at_ms = payment.updated_at_ms
        await session.commit()
        return {
            "payment": _payment_dict(payment),
            "concert": await cls._concert_payload(session, concert),
            "sandbox": True,
        }

    @classmethod
    async def request_additional_capacity(
        cls,
        session: AsyncSession,
        concert_id: str,
        organizer_id: str,
        additional_capacity: int,
        reason: str,
    ) -> Dict[str, Any]:
        concert = await cls._owned_concert(session, concert_id, organizer_id)
        if concert.status not in ("active", "pending_allocation", "awaiting_payment"):
            raise HTTPException(status_code=409, detail="Concert cannot request more capacity")
        if concert.requested_capacity + additional_capacity > 100_000:
            raise HTTPException(status_code=422, detail="Requested capacity exceeds the supported limit")
        request = ConcertWorkflowRequestModel(
            id=f"CRQ-{uuid.uuid4().hex[:12].upper()}",
            concert_id=concert.id,
            organizer_id=organizer_id,
            request_type="additional_capacity",
            additional_capacity=additional_capacity,
            reason=reason.strip(),
            status="pending",
            created_at_ms=_now_ms(),
        )
        session.add(request)
        await session.commit()
        return _request_dict(request)

    @classmethod
    async def request_cancellation(
        cls, session: AsyncSession, concert_id: str, organizer_id: str, reason: str
    ) -> Dict[str, Any]:
        concert = await cls._owned_concert(session, concert_id, organizer_id)
        if concert.status in ("cancelled", "completed"):
            raise HTTPException(status_code=409, detail="Concert cannot be cancelled")
        existing = await session.scalar(
            select(ConcertWorkflowRequestModel).where(
                ConcertWorkflowRequestModel.concert_id == concert.id,
                ConcertWorkflowRequestModel.request_type == "cancellation",
                ConcertWorkflowRequestModel.status == "pending",
            )
        )
        if existing:
            raise HTTPException(status_code=409, detail="A cancellation request is already pending")
        request = ConcertWorkflowRequestModel(
            id=f"CRQ-{uuid.uuid4().hex[:12].upper()}",
            concert_id=concert.id,
            organizer_id=organizer_id,
            request_type="cancellation",
            reason=reason.strip(),
            status="pending",
            created_at_ms=_now_ms(),
        )
        session.add(request)
        await session.commit()
        return _request_dict(request)

    @classmethod
    async def review_workflow_request(
        cls,
        session: AsyncSession,
        request_id: str,
        *,
        approved: bool,
        notes: str,
        reviewer_id: str,
    ) -> Dict[str, Any]:
        workflow_request = await session.get(ConcertWorkflowRequestModel, request_id)
        if not workflow_request:
            raise HTTPException(status_code=404, detail="Concert request not found")
        if workflow_request.status != "pending":
            raise HTTPException(status_code=409, detail="Concert request was already reviewed")
        concert = await session.get(ConcertModel, workflow_request.concert_id)
        if not concert:
            raise HTTPException(status_code=404, detail="Concert not found")

        workflow_request.status = "approved" if approved else "rejected"
        workflow_request.reviewed_by = reviewer_id
        workflow_request.review_notes = notes.strip()
        if approved and workflow_request.request_type == "additional_capacity":
            concert.requested_capacity += workflow_request.additional_capacity or 0
            concert.estimated_coordination_fee = (
                concert.requested_capacity * concert.coordination_fee_per_space
            )
            concert.status = "pending_allocation"
        elif approved and workflow_request.request_type == "cancellation":
            payments = (
                await session.scalars(
                select(ConcertCoordinationPaymentModel)
                    .where(ConcertCoordinationPaymentModel.concert_id == concert.id)
                    .order_by(ConcertCoordinationPaymentModel.created_at_ms.desc())
                )
            ).all()
            for payment in payments:
                if payment.status not in ("paid", "partially_refunded"):
                    continue
                outstanding = payment.total_amount - payment.refunded_amount
                if outstanding <= 0:
                    continue
                if not MockCoordinationPaymentGateway.refund(outstanding):
                    raise HTTPException(
                        status_code=502,
                        detail="Payment provider did not confirm the cancellation refund",
                    )
                payment.refunded_amount += outstanding
                payment.status = "refunded"
                payment.reviewed_by = reviewer_id
                payment.refund_reason = workflow_request.reason
                payment.updated_at_ms = _now_ms()
            refundable_payments = [
                payment
                for payment in payments
                if payment.status in ("paid", "partially_refunded", "refunded")
            ]
            if refundable_payments and all(
                payment.status == "refunded" for payment in refundable_payments
            ):
                concert.organiser_payment_status = "refunded"
            concert.status = "cancelled"
            allocations = (
                await session.scalars(
                    select(ConcertProviderAllocationModel).where(
                        ConcertProviderAllocationModel.concert_id == concert.id
                    )
                )
            ).all()
            for allocation in allocations:
                allocation.status = "released"
        concert.updated_at_ms = _now_ms()
        await session.commit()
        return {
            "request": _request_dict(workflow_request),
            "concert": await cls._concert_payload(session, concert),
        }

    @classmethod
    async def refund_payment(
        cls,
        session: AsyncSession,
        concert_id: str,
        amount: int,
        *,
        reviewer_id: str,
        reason: str,
    ) -> Dict[str, Any]:
        concert = await session.get(ConcertModel, concert_id)
        if not concert:
            raise HTTPException(status_code=404, detail="Concert not found")
        payment = await session.scalar(
            select(ConcertCoordinationPaymentModel)
            .where(ConcertCoordinationPaymentModel.concert_id == concert.id)
            .order_by(ConcertCoordinationPaymentModel.created_at_ms.desc())
            .limit(1)
        )
        if not payment or payment.status not in ("paid", "partially_refunded"):
            raise HTTPException(status_code=409, detail="No refundable coordination payment exists")
        outstanding = payment.total_amount - payment.refunded_amount
        if amount > outstanding:
            raise HTTPException(status_code=422, detail="Refund exceeds the remaining paid amount")
        if not MockCoordinationPaymentGateway.refund(amount):
            raise HTTPException(status_code=502, detail="Payment provider did not confirm the refund")
        payment.refunded_amount += amount
        payment.reviewed_by = reviewer_id
        payment.refund_reason = reason.strip()
        payment.status = "refunded" if payment.refunded_amount == payment.total_amount else "partially_refunded"
        payment.updated_at_ms = _now_ms()
        concert.organiser_payment_status = payment.status
        concert.updated_at_ms = payment.updated_at_ms
        await session.commit()
        return _payment_dict(payment)

    @classmethod
    async def complete_concert(
        cls, session: AsyncSession, concert_id: str, reviewer_id: str
    ) -> Dict[str, Any]:
        concert = await session.get(ConcertModel, concert_id)
        if not concert:
            raise HTTPException(status_code=404, detail="Concert not found")
        if concert.status != "active" or concert.event_date >= date.today().isoformat():
            raise HTTPException(
                status_code=409,
                detail="Only active concerts whose event date has passed can be completed",
            )
        concert.status = "completed"
        concert.updated_at_ms = _now_ms()
        allocations = (
            await session.scalars(
                select(ConcertProviderAllocationModel).where(
                    ConcertProviderAllocationModel.concert_id == concert.id
                )
            )
        ).all()
        for allocation in allocations:
            allocation.status = "released"
        concert.reviewed_by = reviewer_id
        await session.commit()
        return await cls._concert_payload(session, concert)

    @classmethod
    async def list_pending_concerts(cls, session: AsyncSession) -> List[Dict[str, Any]]:
        rows = (
            await session.scalars(
                select(ConcertModel)
                .where(ConcertModel.status == "pending_approval")
                .order_by(ConcertModel.created_at_ms)
            )
        ).all()
        return [await cls._concert_payload(session, concert) for concert in rows]

    @classmethod
    async def list_admin_concerts(cls, session: AsyncSession) -> List[Dict[str, Any]]:
        rows = (
            await session.scalars(
                select(ConcertModel).order_by(
                    ConcertModel.event_date.desc(), ConcertModel.created_at_ms.desc()
                )
            )
        ).all()
        return [await cls._concert_payload(session, concert) for concert in rows]

    @classmethod
    async def list_pending_requests(cls, session: AsyncSession) -> List[Dict[str, Any]]:
        rows = (
            await session.scalars(
                select(ConcertWorkflowRequestModel)
                .where(ConcertWorkflowRequestModel.status == "pending")
                .order_by(ConcertWorkflowRequestModel.created_at_ms)
            )
        ).all()
        return [_request_dict(row) for row in rows]

    @classmethod
    async def list_payments(
        cls, session: AsyncSession, concert_id: str, organizer_id: str
    ) -> List[Dict[str, Any]]:
        await cls._owned_concert(session, concert_id, organizer_id)
        rows = (
            await session.scalars(
                select(ConcertCoordinationPaymentModel)
                .where(
                    ConcertCoordinationPaymentModel.concert_id == concert_id,
                    ConcertCoordinationPaymentModel.organizer_id == organizer_id,
                )
                .order_by(ConcertCoordinationPaymentModel.created_at_ms.desc())
            )
        ).all()
        return [_payment_dict(row) for row in rows]

    @classmethod
    async def get_invoice(
        cls, session: AsyncSession, concert_id: str, organizer_id: str
    ) -> Dict[str, Any]:
        concert = await cls._owned_concert(session, concert_id, organizer_id)
        payment = await session.scalar(
            select(ConcertCoordinationPaymentModel)
            .where(
                ConcertCoordinationPaymentModel.concert_id == concert_id,
                ConcertCoordinationPaymentModel.organizer_id == organizer_id,
                ConcertCoordinationPaymentModel.status.in_(("paid", "partially_refunded", "refunded")),
            )
            .order_by(ConcertCoordinationPaymentModel.created_at_ms.desc())
            .limit(1)
        )
        if not payment:
            raise HTTPException(status_code=409, detail="Invoice is available after a verified payment")
        return {
            "invoiceNumber": payment.id,
            "transactionId": payment.transaction_id,
            "concertName": concert.name,
            "venue": concert.venue,
            "eventDate": concert.event_date,
            "organizerId": concert.organizer_id,
            "confirmedCapacity": payment.confirmed_capacity,
            "coordinationFeePerSpace": payment.fee_per_space,
            "coordinationFeeTotal": payment.coordination_fee_total,
            "totalPaid": payment.total_amount,
            "refundedAmount": payment.refunded_amount,
            "paymentStatus": payment.status,
            "paymentMethod": payment.payment_method,
            "issuedAt": payment.updated_at_ms,
            "gateway": payment.gateway,
        }

    @classmethod
    async def get_analytics(
        cls,
        session: AsyncSession,
        concert_id: str,
        organizer_id: str,
        *,
        from_date: Optional[date] = None,
        to_date: Optional[date] = None,
        vehicle_category: Optional[str] = None,
        provider_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        concert = await cls._owned_concert(session, concert_id, organizer_id)
        allocation_rows = (
            await session.execute(
                select(ConcertProviderAllocationModel, PrivatePropertyModel)
                .join(
                    PrivatePropertyModel,
                    ConcertProviderAllocationModel.provider_id == PrivatePropertyModel.id,
                )
                .where(
                    ConcertProviderAllocationModel.concert_id == concert.id,
                    ConcertProviderAllocationModel.status == "confirmed",
                )
            )
        ).all()
        location_provider = {
            provider.linked_location_id: provider.id
            for _, provider in allocation_rows
            if provider.linked_location_id
        }
        provider_names = {provider.id: provider.property_name for _, provider in allocation_rows}
        provider_ids = list(provider_names)
        settlements = (
            await session.scalars(
                select(OwnerSettlementModel).where(
                    OwnerSettlementModel.property_id.in_(provider_ids)
                )
            )
        ).all() if provider_ids else []
        settlements_by_provider: Dict[str, List[str]] = {}
        for settlement in settlements:
            settlements_by_provider.setdefault(settlement.property_id, []).append(settlement.status)

        statement = select(BookingModel).where(
            BookingModel.event_id == concert.id,
            BookingModel.phase.in_(("holding", "active", "completed")),
        )
        if from_date and to_date and from_date > to_date:
            raise HTTPException(
                status_code=422,
                detail="The start date must be on or before the end date",
            )
        if from_date:
            statement = statement.where(
                BookingModel.created_at_ms >= int(
                    datetime.combine(from_date, time.min, tzinfo=timezone.utc).timestamp() * 1000
                )
            )
        if to_date:
            statement = statement.where(
                BookingModel.created_at_ms < int(
                    datetime.combine(to_date, time.max, tzinfo=timezone.utc).timestamp() * 1000
                )
            )
        if vehicle_category:
            statement = statement.where(BookingModel.vehicle_category == vehicle_category)
        if provider_id:
            location_ids = [
                location_id
                for location_id, linked_provider_id in location_provider.items()
                if linked_provider_id == provider_id
            ]
            statement = statement.where(BookingModel.location_id.in_(location_ids))
        bookings = (await session.scalars(statement)).all()

        daily_counts: Dict[str, int] = {}
        vehicle_counts = {"two_wheeler": 0, "four_wheeler": 0}
        provider_counts = {key: 0 for key in provider_names}
        attendee_collection = 0
        for booking in bookings:
            day = datetime.fromtimestamp(
                booking.created_at_ms / 1000, tz=timezone.utc
            ).date().isoformat()
            daily_counts[day] = daily_counts.get(day, 0) + 1
            category = booking.vehicle_category
            if category in vehicle_counts:
                vehicle_counts[category] += 1
            linked_provider = location_provider.get(booking.location_id)
            if linked_provider:
                provider_counts[linked_provider] = provider_counts.get(linked_provider, 0) + 1
            attendee_collection += booking.total_amount or booking.min_prepaid_amount

        provider_distribution = []
        for provider_id_item, provider_name in provider_names.items():
            statuses = settlements_by_provider.get(provider_id_item, [])
            settlement_status = (
                "paid" if statuses and all(status == "paid" for status in statuses)
                else "pending" if statuses
                else "not_available"
            )
            provider_distribution.append(
                {
                    "providerId": provider_id_item,
                    "providerName": provider_name,
                    "confirmedCapacity": next(
                        allocation.confirmed_capacity
                        for allocation, provider in allocation_rows
                        if provider.id == provider_id_item
                    ),
                    "bookingCount": provider_counts.get(provider_id_item, 0),
                    "settlementStatus": settlement_status,
                }
            )

        booking_count = len(bookings)
        latest_payment = await session.scalar(
            select(ConcertCoordinationPaymentModel)
            .where(ConcertCoordinationPaymentModel.concert_id == concert.id)
            .order_by(ConcertCoordinationPaymentModel.created_at_ms.desc())
            .limit(1)
        )
        net_paid = await cls._net_coordination_paid(session, concert.id)
        return {
            "concertId": concert.id,
            "requestedCapacity": concert.requested_capacity,
            "confirmedCapacity": concert.confirmed_capacity,
            "totalBookings": booking_count,
            "remainingCapacity": max(0, concert.confirmed_capacity - booking_count),
            "utilisationPercentage": round(
                booking_count / concert.confirmed_capacity * 100, 1
            ) if concert.confirmed_capacity else 0,
            "vehicleBookings": vehicle_counts,
            "dailyBookingTrends": [
                {"date": key, "bookings": value}
                for key, value in sorted(daily_counts.items())
            ],
            "providerDistribution": provider_distribution,
            "attendeeParkingCollection": attendee_collection,
            "providerSettlementStatus": {
                "paid": sum(
                    1 for row in provider_distribution if row["settlementStatus"] == "paid"
                ),
                "pending": sum(
                    1 for row in provider_distribution if row["settlementStatus"] == "pending"
                ),
                "notAvailable": sum(
                    1 for row in provider_distribution if row["settlementStatus"] == "not_available"
                ),
            },
            "coordinationFeePaid": net_paid,
            "coordinationPaymentStatus": concert.organiser_payment_status,
            "concertStatus": concert.status,
            "filters": {
                "fromDate": from_date.isoformat() if from_date else None,
                "toDate": to_date.isoformat() if to_date else None,
                "vehicleCategory": vehicle_category,
                "providerId": provider_id,
            },
        }
