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


def test_b2b_quote_generation_eden_gardens():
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
    assert res.status_code == 200
    data = res.json()
    assert data["venue_id"] == "eden-gardens"
    assert data["demand_cars"] == 2000
    assert data["total_billable_hours"] == 7.5  # 5 + (90+60)/60
    assert data["contracted_bays"] == 2100  # 2000 + 5% buffer (100)
    assert data["gross_wholesale_inr"] > 0
    assert data["platform_margin_inr"] > 0
    assert data["total_contract_inr"] > data["gross_wholesale_inr"]
    assert len(data["lot_breakdown"]) >= 3


def test_b2b_contract_and_batch_assignment():
    # 1. Create contract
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
    assert contract_res.status_code == 200
    contract_data = contract_res.json()["contract"]
    contract_id = contract_data["contract_id"]

    # 2. Batch assign slots with direction-aware routing
    assign_payload = {
        "event_id": contract_id,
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
    assert assign_res.status_code == 200
    assign_data = assign_res.json()
    assert assign_data["assigned_count"] == 3
    passes = assign_data["passes"]
    assert len(passes) == 3

    # Check that each pass has cryptographic proof
    for p in passes:
        assert p["qr_payload_nonce"].startswith("ed25519-")
        assert len(p["ed25519_signature"]) > 10
        assert p["walking_distance_meters"] > 0

    # 3. Validate one pass via attendant endpoint
    first_pass = passes[0]
    validate_res = client.post(
        "/api/v1/b2b/events/passes/validate",
        json={"qr_nonce": first_pass["qr_payload_nonce"]},
    )
    assert validate_res.status_code == 200
    val_data = validate_res.json()
    assert val_data["valid"] is True
    assert val_data["verification_time_ms"] < 1000

    # Double entry check
    validate_res2 = client.post(
        "/api/v1/b2b/events/passes/validate",
        json={"qr_nonce": first_pass["qr_payload_nonce"]},
    )
    assert validate_res2.status_code == 200
    assert validate_res2.json().get("already_checked_in") is True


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
    assert res.status_code == 200
    data = res.json()
    assert data["incident_active"] is True
    assert "Red Road closed" in data["alert_message"]
