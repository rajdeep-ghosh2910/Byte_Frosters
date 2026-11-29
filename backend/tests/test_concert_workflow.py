from __future__ import annotations

from datetime import date, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app


def _login(client: TestClient, role: str, identifier: str) -> str:
    response = client.post(
        "/api/v1/auth/login",
        json={
            "role": role,
            "identifier": identifier,
            "secret": "482910",
            "use_otp": True,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def test_concert_capacity_must_be_confirmed_before_payment() -> None:
    with TestClient(app) as client:
        organizer_token = _login(client, "organizer", "riya@milanmela.in")
        operations_token = _login(client, "operations_manager", "ops@parkview.in")
        driver_token = _login(client, "driver", "+91 98300 41290")
        headers = {"Authorization": f"Bearer {organizer_token}"}
        operations_headers = {"Authorization": f"Bearer {operations_token}"}
        driver_headers = {"Authorization": f"Bearer {driver_token}"}
        event_date = (date.today() + timedelta(days=30)).isoformat()
        suffix = uuid4().hex[:8]

        created = client.post(
            "/api/v1/organizer/concerts",
            headers=headers,
            json={
                "name": f"Capacity workflow {suffix}",
                "description": "Organizer coordination workflow test",
                "venue": "ParkView Test Venue",
                "venue_address": "1 Test Road, Kolkata",
                "event_date": event_date,
                "start_time": "18:00",
                "end_time": "22:00",
                "expected_audience": 500,
                "requested_capacity": 3,
            },
        )
        assert created.status_code == 201, created.text
        concert = created.json()["concert"]
        concert_id = concert["id"]
        assert concert["estimatedCoordinationFee"] == 30
        assert "twoWheelerCapacity" not in concert
        assert "fourWheelerCapacity" not in concert

        submitted = client.post(
            f"/api/v1/organizer/concerts/{concert_id}/submit",
            headers=headers,
        )
        assert submitted.status_code == 200, submitted.text
        approved = client.post(
            f"/api/v1/organizer/concerts/admin/{concert_id}/approval",
            headers=operations_headers,
            json={"approved": True, "notes": "Approved for verified allocation"},
        )
        assert approved.status_code == 200, approved.text

        early_payment = client.post(
            f"/api/v1/organizer/concerts/{concert_id}/payments",
            headers=headers,
            json={"payment_method": "upi"},
        )
        assert early_payment.status_code == 409

        provider_response = client.get(
            "/api/v1/organizer/concerts/admin/providers",
            headers=operations_headers,
        )
        assert provider_response.status_code == 200, provider_response.text
        provider = provider_response.json()["providers"][0]
        assert provider["verifiedCapacity"] >= 3

        partial_allocation = client.put(
            f"/api/v1/organizer/concerts/admin/{concert_id}/allocations",
            headers=operations_headers,
            json={
                "allocations": [
                    {"provider_id": provider["id"], "confirmed_capacity": 2}
                ]
            },
        )
        assert partial_allocation.status_code == 200, partial_allocation.text
        assert partial_allocation.json()["concert"]["status"] == "pending_allocation"
        assert partial_allocation.json()["concert"]["confirmedCapacity"] == 2

        full_allocation = client.put(
            f"/api/v1/organizer/concerts/admin/{concert_id}/allocations",
            headers=operations_headers,
            json={
                "allocations": [
                    {"provider_id": provider["id"], "confirmed_capacity": 3}
                ]
            },
        )
        assert full_allocation.status_code == 200, full_allocation.text
        assert full_allocation.json()["concert"]["status"] == "awaiting_payment"

        paid = client.post(
            f"/api/v1/organizer/concerts/{concert_id}/payments",
            headers=headers,
            json={"payment_method": "upi"},
        )
        assert paid.status_code == 200, paid.text
        result = paid.json()
        assert result["payment"]["status"] == "paid"
        assert result["payment"]["totalPayable"] == 30
        assert result["payment"]["gateway"] == "mock_sandbox"
        assert result["concert"]["status"] == "active"

        location = client.get(
            f"/api/v1/locations/{provider['locationId']}",
            headers=driver_headers,
        )
        assert location.status_code == 200, location.text
        location_data = location.json()["location"]
        zone = location_data["zones"][0]
        slot = next(item for item in zone["slots"] if item["status"] == "available")
        lock = client.post(
            "/api/v1/locks",
            headers=driver_headers,
            json={
                "location_id": location_data["id"],
                "zone_id": zone["id"],
                "slot_id": slot["id"],
            },
        )
        assert lock.status_code == 200, lock.text
        booking = client.post(
            "/api/v1/bookings",
            headers=driver_headers,
            json={
                "location_id": location_data["id"],
                "zone_id": zone["id"],
                "slot_id": slot["id"],
                "payment_method": "upi",
                "hold_speed_multiplier": 1,
                "lock_id": lock.json()["lock"]["lockId"],
                "booking_date": event_date,
                "time_slot": "18:00-20:00",
                "duration_hours": 2,
                "vehicle_number": "WB-02-AA-1234",
                "vehicle_category": "two_wheeler",
                "total_amount": 80,
                "event_id": concert_id,
                "event_name": concert["name"],
                "event_venue": concert["venue"],
                "event_date": event_date,
                "event_time": "18:00",
            },
        )
        assert booking.status_code == 200, booking.text

        analytics = client.get(
            f"/api/v1/organizer/concerts/{concert_id}/analytics",
            headers=headers,
        )
        assert analytics.status_code == 200, analytics.text
        report = analytics.json()
        assert report["totalBookings"] == 1
        assert report["remainingCapacity"] == 2
        assert report["vehicleBookings"] == {"two_wheeler": 1, "four_wheeler": 0}
        assert report["attendeeParkingCollection"] == 80
        assert "paymentAuthId" not in report

        duplicate_payment = client.post(
            f"/api/v1/organizer/concerts/{concert_id}/payments",
            headers=headers,
            json={"payment_method": "upi"},
        )
        assert duplicate_payment.status_code == 409

        owner_cannot_allocate = client.put(
            f"/api/v1/organizer/concerts/admin/{concert_id}/allocations",
            headers=headers,
            json={
                "allocations": [
                    {"provider_id": provider["id"], "confirmed_capacity": 3}
                ]
            },
        )
        assert owner_cannot_allocate.status_code == 403


def test_coordination_refunds_are_separate_and_authorized() -> None:
    with TestClient(app) as client:
        organizer_token = _login(client, "organizer", "riya@milanmela.in")
        operations_token = _login(client, "operations_manager", "ops@parkview.in")
        finance_token = _login(client, "finance_manager", "finance@parkview.in")
        organizer_headers = {"Authorization": f"Bearer {organizer_token}"}
        operations_headers = {"Authorization": f"Bearer {operations_token}"}
        finance_headers = {"Authorization": f"Bearer {finance_token}"}
        suffix = uuid4().hex[:8]
        event_date = (date.today() + timedelta(days=45)).isoformat()

        created = client.post(
            "/api/v1/organizer/concerts",
            headers=organizer_headers,
            json={
                "name": f"Refund workflow {suffix}",
                "description": "",
                "venue": "ParkView Test Venue",
                "venue_address": "1 Test Road, Kolkata",
                "event_date": event_date,
                "start_time": "18:00",
                "end_time": "22:00",
                "expected_audience": 500,
                "requested_capacity": 2,
            },
        )
        assert created.status_code == 201, created.text
        concert_id = created.json()["concert"]["id"]
        client.post(
            f"/api/v1/organizer/concerts/{concert_id}/submit",
            headers=organizer_headers,
        )
        client.post(
            f"/api/v1/organizer/concerts/admin/{concert_id}/approval",
            headers=operations_headers,
            json={"approved": True, "notes": ""},
        )
        providers = client.get(
            "/api/v1/organizer/concerts/admin/providers",
            headers=operations_headers,
        ).json()["providers"]
        provider = providers[0]
        allocation = client.put(
            f"/api/v1/organizer/concerts/admin/{concert_id}/allocations",
            headers=operations_headers,
            json={
                "allocations": [
                    {"provider_id": provider["id"], "confirmed_capacity": 2}
                ]
            },
        )
        assert allocation.status_code == 200, allocation.text
        payment = client.post(
            f"/api/v1/organizer/concerts/{concert_id}/payments",
            headers=organizer_headers,
            json={"payment_method": "card"},
        )
        assert payment.status_code == 200, payment.text

        forbidden_refund = client.post(
            f"/api/v1/organizer/concerts/admin/{concert_id}/refund",
            headers=organizer_headers,
            json={"amount": 5, "reason": "Organizer cannot self-refund"},
        )
        assert forbidden_refund.status_code == 403

        partial_refund = client.post(
            f"/api/v1/organizer/concerts/admin/{concert_id}/refund",
            headers=finance_headers,
            json={"amount": 5, "reason": "Approved partial refund"},
        )
        assert partial_refund.status_code == 200, partial_refund.text
        assert partial_refund.json()["payment"]["status"] == "partially_refunded"
        assert partial_refund.json()["payment"]["refundedAmount"] == 5

        invalid_refund = client.post(
            f"/api/v1/organizer/concerts/admin/{concert_id}/refund",
            headers=finance_headers,
            json={"amount": 16, "reason": "Exceeds remaining balance"},
        )
        assert invalid_refund.status_code == 422
