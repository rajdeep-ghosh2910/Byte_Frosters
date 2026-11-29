import pytest
from starlette.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_b2b_venues_catalog():
    res = client.get("/api/v1/b2b/events/venues")
    assert res.status_code == 200
    data = res.json()
    assert "venues" in data
    venue_ids = [v["id"] for v in data["venues"]]
    assert "eden-gardens" in venue_ids


def test_b2b_quote_is_unavailable_without_supplier_rates():
    payload = {
        "venue_id": "eden-gardens",
        "event_name": "KKR vs CSK Derby • Eden Gardens",
        "duration_hours": 5.0,
        "demand_cars": 2000,
        "ingress_buffer_mins": 90,
        "egress_buffer_mins": 60,
        "margin_percentage": 18.0,
    }
    res = client.post("/api/v1/b2b/events/quote", json=payload)
    assert res.status_code == 503
    assert "Supplier rates" in res.json()["detail"]


def test_b2b_contract_and_pass_assignment_require_confirmed_supplier_inventory():
    contract_res = client.post(
        "/api/v1/b2b/events/contract",
        json={
            "quote_id": "QTE-TEST-001",
            "event_name": "KKR vs CSK Derby",
            "venue_id": "eden-gardens",
            "event_date": "May 18, 2026",
            "time_window": "05:00 PM - 10:00 PM",
        },
    )
    assert contract_res.status_code == 503

    assign_payload = {
        "event_id": "CTR-TEST-001",
        "attendees": [
            {
                "ticket_ref": "BMS-EDEN-001",
                "attendee_name": "Aarav Roy",
                "attendee_phone": "+91 98300 11111",
                "ingress_direction": "HOWRAH",
                "venue_gate_id": "G03",
            },
            {
                "ticket_ref": "BMS-EDEN-002",
                "attendee_name": "Riya Sen",
                "attendee_phone": "+91 98300 22222",
                "ingress_direction": "VIDYASAGAR_SETU",
                "venue_gate_id": "G01",
            },
            {
                "ticket_ref": "BMS-EDEN-003",
                "attendee_name": "Debashis Ghosh",
                "attendee_phone": "+91 98300 33333",
                "ingress_direction": "SOUTH_EM_BYPASS",
                "venue_gate_id": "G08",
            },
        ],
    }
    assign_res = client.post("/api/v1/b2b/events/batch-assign", json=assign_payload)
    assert assign_res.status_code == 404


def test_b2b_self_healing_incident_simulation():
    res = client.post(
        "/api/v1/b2b/events/simulate-incident",
        json={
            "event_id": "CTR-TEST-001",
            "incident_type": "corridor_blocked",
            "blocked_corridor": "RED_ROAD",
            "affected_lot_id": "lot-curzon-turf",
        },
    )
    assert res.status_code == 404
