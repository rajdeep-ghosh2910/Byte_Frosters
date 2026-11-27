from __future__ import annotations

from typing import Any, Dict, List


def generate_parking_floor(
    *,
    zone_id: str,
    label: str,
    short_label: str,
    prefix: str,
    rows: int,
    cols: int,
    aisle_after_rows: List[int],
    entry_label: str,
    exit_label: str,
    seed_offset: int = 0,
    occupancy_bias: float = 0.42,
) -> Dict[str, Any]:
    slots: List[Dict[str, Any]] = []
    for r in range(rows):
        row_letter = chr(65 + r)
        for c in range(cols):
            num = c + 1
            slot_id = f"{prefix}{row_letter}{num:02d}"
            h_val = ((r * 31 + c * 17 + seed_offset * 13) % 100) / 100.0

            status = "available"
            if h_val < 0.06:
                status = "blocked"
            elif h_val < 0.06 + occupancy_bias * 0.72:
                status = "taken"
            elif h_val < 0.06 + occupancy_bias:
                status = "held"

            size = "standard"
            if r == 0 and c < 2:
                size = "accessible"
            elif c == cols - 1 and r < 2:
                size = "ev"
            elif r == rows - 1 and c % 3 == 0:
                size = "compact"

            slots.append(
                {
                    "id": slot_id,
                    "zoneId": zone_id,
                    "row": r,
                    "col": c,
                    "status": status,
                    "size": size,
                }
            )

    return {
        "id": zone_id,
        "label": label,
        "shortLabel": short_label,
        "rows": rows,
        "cols": cols,
        "aisleAfterRows": aisle_after_rows,
        "entryLabel": entry_label,
        "exitLabel": exit_label,
        "slots": slots,
    }


def recompute_availability(loc: Dict[str, Any]) -> Dict[str, Any]:
    total = 0
    available = 0
    for z in loc["zones"]:
        total += len(z["slots"])
        available += sum(1 for s in z["slots"] if s["status"] == "available")
    loc["totalSpots"] = total
    loc["availableSpots"] = available
    return loc


def build_initial_locations() -> List[Dict[str, Any]]:
    raw = [
        {
            "id": "quest-mall",
            "name": "Quest Mall Multi-Level",
            "subtitle": "Basement B1 & B2 Smart Bays",
            "category": "mall",
            "neighborhood": "Ballygunge / Park Circus",
            "address": "33 Syed Amir Ali Ave, Kolkata 700017",
            "distanceKm": 0.6,
            "walkMinutes": 2,
            "walkDestination": "Quest Atrium & Food Court",
            "pricePerHour": 60,
            "minHours": 1,
            "peakMultiplier": 1.25,
            "rating": 4.8,
            "visibleTo": "all",
            "coordinates": {"x": 58, "y": 54},
            "openHours": "09:00 AM – 11:30 PM",
            "features": ["CCTV Monitored", "EV Fast Charge", "Covered Basement", "Lift to Lobby"],
            "imageGradient": "from-slate-800 via-blue-950 to-teal-900",
            "zones": [
                generate_parking_floor(
                    zone_id="quest-b1",
                    label="Level B1 — Luxury Atrium Wing",
                    short_label="B1",
                    prefix="",
                    rows=4,
                    cols=6,
                    aisle_after_rows=[1],
                    entry_label="Syed Amir Ali Ramp IN",
                    exit_label="Beck Bagan Exit",
                    seed_offset=3,
                    occupancy_bias=0.45,
                ),
                generate_parking_floor(
                    zone_id="quest-b2",
                    label="Level B2 — Cineplex & Dining",
                    short_label="B2",
                    prefix="L2-",
                    rows=4,
                    cols=6,
                    aisle_after_rows=[1],
                    entry_label="Spiral Ramp B2",
                    exit_label="South Exit Gate",
                    seed_offset=9,
                    occupancy_bias=0.35,
                ),
            ],
        },
        {
            "id": "south-city-mall",
            "name": "South City Mall Plaza",
            "subtitle": "ANPR Automated Parking Deck",
            "category": "mall",
            "neighborhood": "Jadavpur / Prince Anwar Shah",
            "address": "375 Prince Anwar Shah Rd, Kolkata 700068",
            "distanceKm": 2.8,
            "walkMinutes": 3,
            "walkDestination": "Main Mall Concourse",
            "pricePerHour": 50,
            "minHours": 1,
            "rating": 4.6,
            "visibleTo": "all",
            "coordinates": {"x": 46, "y": 78},
            "openHours": "10:00 AM – 11:00 PM",
            "features": ["24/7 Guards", "EV Bays", "Wheelchair Ramp"],
            "imageGradient": "from-indigo-950 via-slate-900 to-cyan-900",
            "zones": [
                generate_parking_floor(
                    zone_id="sc-p1",
                    label="P1 — North Concourse",
                    short_label="P1",
                    prefix="",
                    rows=4,
                    cols=5,
                    aisle_after_rows=[1],
                    entry_label="Anwar Shah Entry",
                    exit_label="Jadavpur Exit",
                    seed_offset=5,
                    occupancy_bias=0.5,
                ),
                generate_parking_floor(
                    zone_id="sc-p2",
                    label="P2 — Rooftop Open Deck",
                    short_label="P2",
                    prefix="R-",
                    rows=4,
                    cols=5,
                    aisle_after_rows=[1],
                    entry_label="Deck Ramp UP",
                    exit_label="Deck Ramp DOWN",
                    seed_offset=11,
                    occupancy_bias=0.3,
                ),
            ],
        },
        {
            "id": "navratri-milan-mela",
            "name": "Milan Mela Dandiya & Navratri",
            "subtitle": "Event Pop-up Parking — Gate 3",
            "category": "event",
            "neighborhood": "EM Bypass / Science City",
            "address": "Biswa Bangla Mela Prangan, EM Bypass, Kolkata 700046",
            "distanceKm": 1.9,
            "walkMinutes": 4,
            "walkDestination": "Main Stage & Garba Arena",
            "pricePerHour": 80,
            "minHours": 1,
            "rating": 4.9,
            "visibleTo": "all",
            "coordinates": {"x": 78, "y": 44},
            "openHours": "05:00 PM – 02:00 AM",
            "eventDate": "Tonight • 6:30 PM onwards",
            "features": ["Floodlit Turf", "Valet Marshals", "Direct Arena Path"],
            "imageGradient": "from-orange-950 via-amber-900 to-rose-950",
            "zones": [
                generate_parking_floor(
                    zone_id="milan-g3",
                    label="Gate 3 — VIP & Pre-Booked Lawn",
                    short_label="Gate 3",
                    prefix="",
                    rows=4,
                    cols=6,
                    aisle_after_rows=[1],
                    entry_label="EM Bypass Gate 3 IN",
                    exit_label="Service Road OUT",
                    seed_offset=7,
                    occupancy_bias=0.55,
                ),
            ],
        },
        {
            "id": "nicco-park-concert",
            "name": "Nicco Park Live Concert",
            "subtitle": "Salt Lake Sector IV Grounds",
            "category": "event",
            "neighborhood": "Salt Lake Sector IV",
            "address": "Jheel Meel, Sector IV, Bidhannagar, Kolkata 700106",
            "distanceKm": 5.4,
            "walkMinutes": 5,
            "walkDestination": "Amphitheatre Gate B",
            "pricePerHour": 70,
            "minHours": 1,
            "rating": 4.5,
            "visibleTo": "all",
            "coordinates": {"x": 82, "y": 24},
            "openHours": "04:00 PM – 12:30 AM",
            "eventDate": "Sat • 7:00 PM",
            "features": ["Marked Turf Grid", "Marshals On-Site", "Quick Exit Lane"],
            "imageGradient": "from-rose-950 via-orange-900 to-stone-900",
            "zones": [
                generate_parking_floor(
                    zone_id="nicco-z1",
                    label="East Turf — Zone A",
                    short_label="Zone A",
                    prefix="",
                    rows=4,
                    cols=6,
                    aisle_after_rows=[1],
                    entry_label="Chingrighata Entry",
                    exit_label="Salt Lake Bypass Exit",
                    seed_offset=14,
                    occupancy_bias=0.45,
                ),
            ],
        },
        {
            "id": "park-street-govt",
            "name": "Park Street — KMC Smart Bay",
            "subtitle": "Govt Roadside Metered Zone",
            "category": "govt",
            "neighborhood": "Park Street / Camac St",
            "address": "Park Street (Flurys to Allen Park), Kolkata 700016",
            "distanceKm": 1.2,
            "walkMinutes": 1,
            "walkDestination": "Park Street Promenade",
            "pricePerHour": 40,
            "minHours": 1,
            "rating": 4.4,
            "visibleTo": "drivers_only",
            "coordinates": {"x": 38, "y": 38},
            "openHours": "07:00 AM – 11:00 PM",
            "features": ["Traffic Authority Verified", "Roadside Parallel", "Zero Surge"],
            "imageGradient": "from-slate-900 via-stone-800 to-amber-950",
            "zones": [
                generate_parking_floor(
                    zone_id="kmc-ps1",
                    label="North Curb — Allen Park Stretch",
                    short_label="Curb N",
                    prefix="K-",
                    rows=2,
                    cols=8,
                    aisle_after_rows=[0],
                    entry_label="Middleton Row Approach",
                    exit_label="Park St Crossing",
                    seed_offset=2,
                    occupancy_bias=0.48,
                ),
            ],
        },
        {
            "id": "esplanade-govt",
            "name": "Esplanade Metro Govt Zone",
            "subtitle": "Kolkata Traffic Police Regulated",
            "category": "govt",
            "neighborhood": "Esplanade / Maidan",
            "address": "Jawaharlal Nehru Rd, Dharmatala, Kolkata 700013",
            "distanceKm": 2.1,
            "walkMinutes": 2,
            "walkDestination": "Esplanade Metro Gate 4",
            "pricePerHour": 30,
            "minHours": 1,
            "rating": 4.3,
            "visibleTo": "drivers_only",
            "coordinates": {"x": 26, "y": 31},
            "openHours": "06:00 AM – 10:30 PM",
            "features": ["Traffic Authority Verified", "CCTV Signal Cam", "Flat Govt Rate"],
            "imageGradient": "from-zinc-900 via-slate-800 to-emerald-950",
            "zones": [
                generate_parking_floor(
                    zone_id="kmc-esp1",
                    label="Maidan Edge — Regulated Strip",
                    short_label="Strip A",
                    prefix="E-",
                    rows=2,
                    cols=9,
                    aisle_after_rows=[0],
                    entry_label="Dharmatala Entry",
                    exit_label="Red Road Exit",
                    seed_offset=8,
                    occupancy_bias=0.4,
                ),
            ],
        },
    ]
    return [recompute_availability(loc) for loc in raw]


INITIAL_ORGANIZER_EVENTS: List[Dict[str, Any]] = [
    {
        "id": "evt-navratri",
        "name": "Milan Mela Dandiya & Navratri",
        "date": "Tonight",
        "time": "06:30 PM – 01:30 AM",
        "locationName": "Biswa Bangla Mela Prangan, EM Bypass",
        "locationId": "navratri-milan-mela",
        "pricePerHour": 80,
        "spotsCreated": 36,
        "bookedCount": 22,
        "earningsToday": 14240,
        "status": "live",
    },
    {
        "id": "evt-nicco",
        "name": "Nicco Park Live Concert",
        "date": "Sat, Nov 28",
        "time": "07:00 PM – 11:30 PM",
        "locationName": "Salt Lake Sector IV Grounds",
        "locationId": "nicco-park-concert",
        "pricePerHour": 70,
        "spotsCreated": 24,
        "bookedCount": 13,
        "earningsToday": 5460,
        "status": "upcoming",
    },
]

INITIAL_MALL_CAMERAS: List[Dict[str, Any]] = [
    {
        "id": "cam-q-b1-east",
        "name": "CAM-01 • B1 Atrium East",
        "zoneLabel": "Level B1 — Luxury Atrium Wing",
        "rtspUrl": "rtsp://192.168.14.101:554/stream1",
        "status": "online",
        "detectedCars": 11,
        "totalBays": 24,
        "lastPing": "2s ago",
    },
    {
        "id": "cam-q-b2-cine",
        "name": "CAM-02 • B2 Cineplex Ramp",
        "zoneLabel": "Level B2 — Cineplex & Dining",
        "rtspUrl": "rtsp://192.168.14.102:554/stream1",
        "status": "online",
        "detectedCars": 8,
        "totalBays": 24,
        "lastPing": "4s ago",
    },
    {
        "id": "cam-q-gate",
        "name": "CAM-03 • Syed Amir Ali Gate",
        "zoneLabel": "Entry Boom Barrier",
        "rtspUrl": "rtsp://192.168.14.108:554/anpr",
        "status": "syncing",
        "detectedCars": 3,
        "totalBays": 6,
        "lastPing": "11s ago",
    },
]

INITIAL_TRAFFIC_CAMS: List[Dict[str, Any]] = [
    {
        "id": "ktp-cam-parkst",
        "junction": "Park Street × Camac St Signal",
        "corridor": "Park Street Corridor",
        "rtspRef": "KTP-SIG-042",
        "status": "online",
        "curbCandidateLabel": "Allen Park North Curb (110m clear)",
        "estimatedCurbCapacity": 16,
        "coordinates": {"x": 38, "y": 38},
    },
    {
        "id": "ktp-cam-esplanade",
        "junction": "Esplanade Metro Crossing",
        "corridor": "J.L. Nehru Rd",
        "rtspRef": "KTP-SIG-019",
        "status": "online",
        "curbCandidateLabel": "Maidan Edge Strip A (130m clear)",
        "estimatedCurbCapacity": 18,
        "coordinates": {"x": 26, "y": 31},
    },
    {
        "id": "ktp-cam-gariahat",
        "junction": "Gariahat Flyover North",
        "corridor": "Rashbehari Ave",
        "rtspRef": "KTP-SIG-088",
        "status": "online",
        "curbCandidateLabel": "Ballygunge Market Service Curb (95m clear)",
        "estimatedCurbCapacity": 14,
        "coordinates": {"x": 56, "y": 66},
    },
]
