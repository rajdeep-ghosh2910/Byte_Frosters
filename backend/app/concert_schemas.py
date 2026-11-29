from __future__ import annotations

from datetime import date, time
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class ConcertCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=200)
    description: str = Field(default="", max_length=5000)
    venue: str = Field(..., min_length=2, max_length=200)
    venue_address: str = Field(..., min_length=4, max_length=320)
    event_date: date
    start_time: time
    end_time: time
    expected_audience: int = Field(..., ge=1, le=1_000_000)
    requested_capacity: int = Field(..., ge=1, le=100_000)


class ConcertUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, max_length=5000)
    venue: Optional[str] = Field(default=None, min_length=2, max_length=200)
    venue_address: Optional[str] = Field(default=None, min_length=4, max_length=320)
    event_date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    expected_audience: Optional[int] = Field(default=None, ge=1, le=1_000_000)
    requested_capacity: Optional[int] = Field(default=None, ge=1, le=100_000)


class ConcertApprovalRequest(BaseModel):
    approved: bool
    notes: str = Field(default="", max_length=2000)


class ProviderAllocationItem(BaseModel):
    provider_id: str = Field(..., min_length=1, max_length=64)
    confirmed_capacity: int = Field(..., ge=1, le=100_000)


class ConcertAllocationRequest(BaseModel):
    allocations: List[ProviderAllocationItem] = Field(..., min_length=1)


class CoordinationPaymentRequest(BaseModel):
    payment_method: Literal["upi", "card", "netbanking"]


class AdditionalCapacityRequest(BaseModel):
    additional_capacity: int = Field(..., ge=1, le=100_000)
    reason: str = Field(default="", max_length=2000)


class ConcertCancellationRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=2000)


class ConcertWorkflowDecision(BaseModel):
    approved: bool
    notes: str = Field(default="", max_length=2000)


class CoordinationRefundRequest(BaseModel):
    amount: int = Field(..., ge=1)
    reason: str = Field(..., min_length=3, max_length=2000)
