from __future__ import annotations

import hashlib
import hmac
import json
import time
from typing import AsyncGenerator

from sqlalchemy import func, inspect, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from .config import DATABASE_URL, JWT_SECRET
from .cv_auth import analyze_face_image, generate_demo_face_image
from .db_models import (
    Base,
    MallCameraModel,
    OrganizerEventModel,
    ParkingLocationModel,
    ParkingSlotModel,
    ParkingZoneModel,
    TrafficSignalCamModel,
    UserModel,
    WalletTransactionModel,
)
from . import private_models as _private_models  # noqa: F401 - register ORM tables
from .private_models import (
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
    PropertyDocumentModel,
    PropertyOwnerModel,
    SubscriptionPlanModel,
)
from .seed_data import (
    INITIAL_MALL_CAMERAS,
    INITIAL_ORGANIZER_EVENTS,
    INITIAL_TRAFFIC_CAMS,
    build_initial_locations,
)

_connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    future=True,
    connect_args=_connect_args,
)

async_session_factory = async_sessionmaker(
    bind=engine,
    expire_on_commit=False,
    autoflush=False,
)


def hash_secret(secret: str) -> str:
    return hmac.new(
        JWT_SECRET.encode("utf-8"), secret.encode("utf-8"), hashlib.sha256
    ).hexdigest()


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        yield session


async def init_db_and_seed() -> None:
    """Create schema if missing and idempotently seed Kolkata locations & role accounts."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(_migrate_booking_event_columns)
        await conn.run_sync(_migrate_concert_payment_columns)

    async with async_session_factory() as session:
        loc_count = await session.scalar(select(func.count(ParkingLocationModel.id)))
        if not loc_count:
            for loc in build_initial_locations():
                loc_row = ParkingLocationModel(
                    id=loc["id"],
                    name=loc["name"],
                    subtitle=loc["subtitle"],
                    category=loc["category"],
                    neighborhood=loc["neighborhood"],
                    address=loc["address"],
                    distance_km=loc["distanceKm"],
                    walk_minutes=loc["walkMinutes"],
                    walk_destination=loc["walkDestination"],
                    price_per_hour=loc["pricePerHour"],
                    min_hours=loc["minHours"],
                    peak_multiplier=loc.get("peakMultiplier"),
                    rating=loc["rating"],
                    total_spots=loc["totalSpots"],
                    available_spots=loc["availableSpots"],
                    visible_to=loc["visibleTo"],
                    coord_x=loc["coordinates"]["x"],
                    coord_y=loc["coordinates"]["y"],
                    open_hours=loc["openHours"],
                    event_date=loc.get("eventDate"),
                    features_json=json.dumps(loc.get("features", [])),
                    image_gradient=loc.get("imageGradient", "from-slate-800 to-slate-900"),
                )
                for z in loc["zones"]:
                    zone_row = ParkingZoneModel(
                        id=z["id"],
                        location_id=loc["id"],
                        label=z["label"],
                        short_label=z["shortLabel"],
                        rows=z["rows"],
                        cols=z["cols"],
                        aisle_after_rows_json=json.dumps(z.get("aisleAfterRows", [])),
                        entry_label=z["entryLabel"],
                        exit_label=z["exitLabel"],
                    )
                    for s in z["slots"]:
                        zone_row.slots.append(
                            ParkingSlotModel(
                                pk_id=f"{loc['id']}:{z['id']}:{s['id']}",
                                id=s["id"],
                                zone_id=z["id"],
                                location_id=loc["id"],
                                row_idx=s["row"],
                                col_idx=s["col"],
                                status=s["status"],
                                size=s["size"],
                                price_per_hour=s.get("pricePerHour"),
                            )
                        )
                    loc_row.zones.append(zone_row)
                session.add(loc_row)

            for ev in INITIAL_ORGANIZER_EVENTS:
                session.add(
                    OrganizerEventModel(
                        id=ev["id"],
                        name=ev["name"],
                        date_label=ev["date"],
                        time_label=ev["time"],
                        location_name=ev["locationName"],
                        location_id=ev["locationId"],
                        price_per_hour=ev["pricePerHour"],
                        spots_created=ev["spotsCreated"],
                        booked_count=ev["bookedCount"],
                        earnings_today=ev["earningsToday"],
                        status=ev["status"],
                    )
                )

            for cam in INITIAL_MALL_CAMERAS:
                session.add(
                    MallCameraModel(
                        id=cam["id"],
                        location_id="quest-mall",
                        name=cam["name"],
                        zone_label=cam["zoneLabel"],
                        rtsp_url=cam["rtspUrl"],
                        status=cam["status"],
                        detected_cars=cam["detectedCars"],
                        total_bays=cam["totalBays"],
                        last_ping=cam["lastPing"],
                    )
                )

            for tcam in INITIAL_TRAFFIC_CAMS:
                session.add(
                    TrafficSignalCamModel(
                        id=tcam["id"],
                        junction=tcam["junction"],
                        corridor=tcam["corridor"],
                        rtsp_ref=tcam["rtspRef"],
                        status=tcam["status"],
                        curb_candidate_label=tcam["curbCandidateLabel"],
                        estimated_curb_capacity=tcam["estimatedCurbCapacity"],
                        coord_x=tcam["coordinates"]["x"],
                        coord_y=tcam["coordinates"]["y"],
                    )
                )

        now_ms = int(time.time() * 1000)
        demo_accounts = [
            ("driver", "+91 98300 41290", "Aarav Sen", "482910"),
            ("driver", "aarav.sen@kolkata.in", "Aarav Sen", "482910"),
            ("organizer", "+91 98300 41290", "Riya Chatterjee", "482910"),
            ("organizer", "riya@milanmela.in", "Riya Chatterjee", "482910"),
            ("mall", "+91 98300 41290", "Quest Operations", "482910"),
            ("mall", "ops@questmall.in", "Quest Operations", "482910"),
            ("government", "+91 98300 41290", "Inspector D. Roy (KTP)", "482910"),
            ("government", "inspector.roy@ktp.gov.in", "Inspector D. Roy (KTP)", "482910"),
            ("super_admin", "admin@parkview.in", "Vikram Bose (Super Admin)", "482910"),
            ("operations_manager", "ops@parkview.in", "Ananya Dutta (Ops)", "482910"),
            ("finance_manager", "finance@parkview.in", "S. Mukherjee (Finance)", "482910"),
            ("property_owner", "partner@parkview.in", "Debashis Ghosh (Partner)", "482910"),
            ("parking_attendant", "attendant@parkview.in", "Raju Das (Attendant)", "482910"),
            ("autocare_provider", "autocare@parkview.in", "Karan AutoCare Team", "482910"),
        ]
        for role, ident, name, pw in demo_accounts:
            k = f"{role}:{ident.strip().lower()}"
            uid = f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}"
            existing_user = await session.get(UserModel, uid)
            if existing_user is None:
                existing_user = await session.scalar(
                    select(UserModel).where(
                        UserModel.role == role,
                        func.lower(UserModel.identifier) == ident.strip().lower(),
                    )
                )
            if existing_user is None:
                demo_face = generate_demo_face_image(f"{role}:{name}")
                cv_info = analyze_face_image(demo_face)
                session.add(
                    UserModel(
                        id=uid,
                        role=role,
                        identifier=ident,
                        full_name=name,
                        secret_hash=hash_secret(pw),
                        face_descriptor_json=json.dumps(cv_info.get("descriptor"))
                        if cv_info.get("descriptor")
                        else None,
                        custom_face_enrolled=False,
                        wallet_balance=840,
                        created_at_ms=now_ms,
                    )
                )
                if role == "driver" and ident == "+91 98300 41290":
                    existing_txn = await session.get(WalletTransactionModel, "txn-seed-101")
                    if existing_txn is None:
                        session.add(
                            WalletTransactionModel(
                                id="txn-seed-101",
                                user_id=uid,
                                title="UPI Wallet Initialized",
                                subtitle="aarav.sen@okaxis • Ready",
                                amount=840,
                                txn_type="credit",
                                timestamp_label="Initial balance",
                                created_at_ms=now_ms,
                            )
                        )

        plan_count = await session.scalar(select(func.count(SubscriptionPlanModel.id)))
        if not plan_count:
            for dur, label, price in [
                (1, "ParkView Monthly — 1 Month", 2200),
                (3, "ParkView Quarterly — 3 Months", 6000),
                (6, "ParkView Half-Yearly — 6 Months", 11200),
                (12, "ParkView Annual — 12 Months", 21000),
            ]:
                session.add(
                    SubscriptionPlanModel(
                        id=f"plan-{dur}m",
                        property_id=None,
                        name=label,
                        duration_months=dur,
                        price=price,
                        vehicle_type="Cars",
                        active=True,
                    )
                )

        svc_count = await session.scalar(select(func.count(AutoCareServiceModel.id)))
        if not svc_count:
            for sid, tier, name, desc, w, ic, price in [
                (
                    "ac-basic",
                    "Basic",
                    "AutoCare Basic",
                    "Two exterior foam washes per month at your parked bay.",
                    2,
                    0,
                    499,
                ),
                (
                    "ac-standard",
                    "Standard",
                    "AutoCare Standard",
                    "Four exterior washes per month with tyre dressing.",
                    4,
                    0,
                    899,
                ),
                (
                    "ac-premium",
                    "Premium",
                    "AutoCare Premium",
                    "Four exterior washes and two interior vacuum & sanitization sessions per month.",
                    4,
                    2,
                    1499,
                ),
            ]:
                session.add(
                    AutoCareServiceModel(
                        id=sid,
                        tier=tier,
                        name=name,
                        description=desc,
                        washes_per_month=w,
                        interior_cleans_per_month=ic,
                        price=price,
                        active=True,
                    )
                )

        prov_count = await session.scalar(select(func.count(AutoCareProviderModel.id)))
        if not prov_count:
            session.add(
                AutoCareProviderModel(
                    id="prov-karan",
                    user_id=f"usr-{hashlib.sha1(b'autocare_provider:autocare@parkview.in').hexdigest()[:10]}",
                    full_name="Karan AutoCare Team",
                    mobile="+91 98301 77420",
                    verified=True,
                    rating=4.9,
                    active=True,
                )
            )
        else:
            provider = await session.scalar(
                select(AutoCareProviderModel).where(
                    AutoCareProviderModel.full_name == "Karan AutoCare Team",
                    AutoCareProviderModel.user_id.is_(None),
                )
            )
            if provider:
                provider.user_id = (
                    f"usr-{hashlib.sha1(b'autocare_provider:autocare@parkview.in').hexdigest()[:10]}"
                )

        priv_count = await session.scalar(select(func.count(PrivatePropertyModel.id)))
        if not priv_count:
            now_ms = int(time.time() * 1000)
            today_str = time.strftime("%Y-%m-%d", time.gmtime())
            owner_key = "property_owner:partner@parkview.in"
            owner_uid = f"usr-{hashlib.sha1(owner_key.encode('utf-8')).hexdigest()[:10]}"
            att_key = "parking_attendant:attendant@parkview.in"
            att_uid = f"usr-{hashlib.sha1(att_key.encode('utf-8')).hexdigest()[:10]}"
            driver_key = "driver:+91 98300 41290"
            driver_uid = f"usr-{hashlib.sha1(driver_key.encode('utf-8')).hexdigest()[:10]}"
            fin_key = "finance_manager:finance@parkview.in"
            fin_uid = f"usr-{hashlib.sha1(fin_key.encode('utf-8')).hexdigest()[:10]}"

            session.add(
                PropertyOwnerModel(
                    id="owner-seed-debashis",
                    user_id=owner_uid,
                    full_name="Debashis Ghosh",
                    mobile="+91 98311 22001",
                    email="partner@parkview.in",
                    address="42 Ballygunge Circular Rd, Kolkata 700019",
                    identity_type="Aadhaar",
                    identity_ref="XXXX-XXXX-4419",
                    verified=True,
                    created_at_ms=now_ms,
                )
            )

            linked_loc_id = "priv-pv-kol-001"
            session.add(
                PrivatePropertyModel(
                    id="seed-prop-ballygunge",
                    property_code="PV-KOL-001",
                    owner_id="owner-seed-debashis",
                    owner_user_id=owner_uid,
                    linked_location_id=linked_loc_id,
                    property_name="Ballygunge Heritage Courtyard",
                    full_address="42 Ballygunge Circular Rd, Ballygunge, Kolkata 700019",
                    neighborhood="Ballygunge",
                    lat=22.5236,
                    lng=88.3652,
                    property_type="Private garage",
                    approx_area_sqft=2600,
                    estimated_capacity=12,
                    verified_capacity=12,
                    vehicle_types_json=json.dumps(["Two-wheelers", "Cars", "SUVs"]),
                    facilities_json=json.dumps(
                        {
                            "covered": True,
                            "gated": True,
                            "cctv": True,
                            "lighting": True,
                            "electricity": True,
                            "water": True,
                            "roadAccess": True,
                            "security": True,
                        }
                    ),
                    legal_declaration=True,
                    status="Active",
                    hourly_rate=50,
                    daily_rate=300,
                    verification_notes="Physical inspection verified 12 gated covered bays with 24x7 CCTV.",
                    created_at_ms=now_ms - 86400_000 * 35,
                    updated_at_ms=now_ms,
                )
            )
            session.add(
                PrivatePropertyModel(
                    id="seed-prop-saltlake",
                    property_code=None,
                    owner_id="owner-seed-debashis",
                    owner_user_id=owner_uid,
                    linked_location_id=None,
                    property_name="Salt Lake Sector V Drive-In Plot",
                    full_address="Plot EN-29, Sector V, Bidhannagar, Kolkata 700091",
                    neighborhood="Salt Lake Sector V",
                    lat=22.5735,
                    lng=88.4331,
                    property_type="Open plot",
                    approx_area_sqft=4200,
                    estimated_capacity=18,
                    verified_capacity=None,
                    vehicle_types_json=json.dumps(["Cars", "SUVs", "Two-wheelers"]),
                    facilities_json=json.dumps(
                        {
                            "covered": False,
                            "gated": True,
                            "cctv": True,
                            "lighting": True,
                            "electricity": True,
                            "water": False,
                            "roadAccess": True,
                            "security": True,
                        }
                    ),
                    legal_declaration=True,
                    status="Under Review",
                    hourly_rate=40,
                    daily_rate=260,
                    verification_notes="Submitted for site inspection scheduling.",
                    created_at_ms=now_ms - 86400_000 * 2,
                    updated_at_ms=now_ms,
                )
            )

            # Sync PV-KOL-001 into live ParkingLocationModel + Zone + 12 Slots
            loc_row = ParkingLocationModel(
                id=linked_loc_id,
                name="Ballygunge Heritage Courtyard (PV-KOL-001)",
                subtitle="Verified ParkView Private Partner • 12 managed bays",
                category="PRIVATE_PROPERTY",
                neighborhood="Ballygunge",
                address="42 Ballygunge Circular Rd, Ballygunge, Kolkata 700019",
                distance_km=2.1,
                walk_minutes=3,
                walk_destination="Ballygunge Circular Rd",
                price_per_hour=50,
                min_hours=1,
                peak_multiplier=1.0,
                rating=4.9,
                total_spots=12,
                available_spots=10,
                visible_to="all",
                coord_x=60,
                coord_y=64,
                open_hours="Open 24 Hours • ParkView Managed",
                features_json=json.dumps(
                    [
                        "Covered Bays",
                        "Gated Access",
                        "CCTV Security",
                        "ParkView Attendant",
                        "EV Charging Ready",
                    ]
                ),
                image_gradient="from-emerald-800 via-emerald-900 to-slate-900",
            )
            zone_row = ParkingZoneModel(
                id="zone-pv-kol-001",
                location_id=linked_loc_id,
                label="PV-KOL-001 Courtyard Bays",
                short_label="Main Yard",
                rows=3,
                cols=4,
                aisle_after_rows_json="[]",
                entry_label="ParkView Gate In",
                exit_label="Attendant Exit",
            )
            for idx in range(12):
                slot_code = f"P-{idx + 1:02d}"
                slot_status = "held" if idx in (0, 1) else "available"
                zone_row.slots.append(
                    ParkingSlotModel(
                        pk_id=f"{linked_loc_id}:zone-pv-kol-001:{slot_code}",
                        id=slot_code,
                        zone_id="zone-pv-kol-001",
                        location_id=linked_loc_id,
                        row_idx=idx // 4,
                        col_idx=idx % 4,
                        status=slot_status,
                        size="regular",
                        price_per_hour=50,
                    )
                )
            loc_row.zones.append(zone_row)
            session.add(loc_row)

            session.add_all(
                [
                    PropertyDocumentModel(
                        id="doc-seed-deed",
                        property_id="seed-prop-ballygunge",
                        doc_type="ownership_proof",
                        file_name="ballygunge-property-deed.pdf",
                        mime_type="application/pdf",
                        content_data="",
                        uploaded_by=owner_uid,
                        created_at_ms=now_ms - 86400_000 * 35,
                    ),
                    PropertyDocumentModel(
                        id="doc-seed-photo",
                        property_id="seed-prop-ballygunge",
                        doc_type="photo",
                        file_name="courtyard-entry-gate.jpg",
                        mime_type="image/jpeg",
                        content_data="",
                        uploaded_by=owner_uid,
                        created_at_ms=now_ms - 86400_000 * 35,
                    ),
                    PropertyDocumentModel(
                        id="doc-seed-saltlake-deed",
                        property_id="seed-prop-saltlake",
                        doc_type="ownership_proof",
                        file_name="saltlake-plot-allotment.pdf",
                        mime_type="application/pdf",
                        content_data="",
                        uploaded_by=owner_uid,
                        created_at_ms=now_ms - 86400_000 * 2,
                    ),
                    PropertyAgreementModel(
                        id="agr-seed-001",
                        property_id="seed-prop-ballygunge",
                        agreement_code="AGR-PV-KOL-001",
                        compensation_rate_per_slot_day=60,
                        effective_from="2026-10-01",
                        effective_to="2027-09-30",
                        signed_by_owner=True,
                        status="active",
                        terms_summary="Standard ParkView Centralized Management Agreement (₹60 per occupied slot-day).",
                        created_at_ms=now_ms - 86400_000 * 32,
                    ),
                    OwnerCompensationRateModel(
                        id="rate-seed-001",
                        property_id="seed-prop-ballygunge",
                        rate_per_occupied_slot_day=60,
                        effective_from="2026-10-01",
                        configured_by=fin_uid,
                        created_at_ms=now_ms - 86400_000 * 32,
                    ),
                    AttendantModel(
                        id="att-seed-raju",
                        user_id=att_uid,
                        full_name="Raju Das",
                        mobile="+91 98304 55110",
                        email="attendant@parkview.in",
                        id_proof_ref="AADHAAR-VERIFIED-7712",
                        verified=True,
                        assigned_property_id="seed-prop-ballygunge",
                        status="active",
                        monthly_salary=14000,
                        created_at_ms=now_ms - 86400_000 * 30,
                    ),
                    AttendantShiftModel(
                        id="shift-seed-001",
                        attendant_id="att-seed-raju",
                        property_id="seed-prop-ballygunge",
                        shift_date=today_str,
                        shift_window="08:00-16:00",
                        attendance_status="present",
                        notes="Morning shift gate active",
                    ),
                    MonthlySubscriptionModel(
                        id="sub-seed-001",
                        plan_id="plan-1m",
                        property_id="seed-prop-ballygunge",
                        customer_user_id=driver_uid,
                        reserved_slot_id="P-01",
                        vehicle_reg="WB-02-PV-2026",
                        start_date="2026-11-01",
                        end_date="2026-11-30",
                        amount_paid=2200,
                        status="active",
                        auto_renew=True,
                        created_at_ms=now_ms - 86400_000 * 14,
                    ),
                    PrivateBookingModel(
                        id="pb-seed-001",
                        property_id="seed-prop-ballygunge",
                        location_id=linked_loc_id,
                        slot_id="P-02",
                        customer_user_id=driver_uid,
                        vehicle_reg="WB-06-KM-9081",
                        vehicle_type="Cars",
                        booking_mode="hourly",
                        start_time_ms=now_ms - 3600_000,
                        end_time_ms=now_ms + 7200_000,
                        amount_paid=150,
                        payment_status="paid",
                        payment_ref="UPI-PV-994201",
                        booking_pin="482190",
                        qr_payload="PVNET|PV-KOL-001|P-02|482190",
                        status="confirmed",
                        created_at_ms=now_ms - 3600_000,
                    ),
                    ParkingSessionModel(
                        id="sess-seed-001",
                        booking_id="pb-seed-001",
                        property_id="seed-prop-ballygunge",
                        slot_id="P-02",
                        attendant_user_id=att_uid,
                        vehicle_reg="WB-06-KM-9081",
                        entry_time_ms=now_ms - 3000_000,
                        exit_time_ms=None,
                        status="active",
                        notes="PIN 482190 verified at courtyard gate",
                    ),
                    OccupancyRecordModel(
                        id="occ-seed-001",
                        property_id="seed-prop-ballygunge",
                        slot_id="P-01",
                        record_date=today_str,
                        source_type="subscription",
                        source_id="sub-seed-001",
                        slot_day_fraction=1.0,
                        billable=True,
                        created_at_ms=now_ms,
                    ),
                    AutoCareBookingModel(
                        id="ac-book-seed-001",
                        service_id="ac-premium",
                        property_id="seed-prop-ballygunge",
                        customer_user_id=driver_uid,
                        subscription_id="sub-seed-001",
                        provider_id="prov-karan",
                        vehicle_reg="WB-02-PV-2026",
                        scheduled_date=today_str,
                        amount_paid=1499,
                        status="completed",
                        rating=5,
                        feedback="Spotless exterior wash and interior sanitization.",
                        created_at_ms=now_ms - 86400_000 * 3,
                    ),
                    OwnerSettlementModel(
                        id="settle-seed-2026-10",
                        settlement_code="SET-PV-KOL-001-2026-10",
                        property_id="seed-prop-ballygunge",
                        owner_id="owner-seed-debashis",
                        period_month="2026-10",
                        verified_capacity=12,
                        operating_days=30,
                        billable_occupied_slot_days=252.0,
                        occupancy_pct=70.0,
                        rate_per_slot_day=60,
                        gross_payout=15120,
                        adjustments=0,
                        net_payout=15120,
                        status="paid",
                        approved_by=fin_uid,
                        paid_at_ms=now_ms - 86400_000 * 10,
                        notes="12 slots × 30 days × 70% occupancy × ₹60/slot-day = ₹15,120",
                        created_at_ms=now_ms - 86400_000 * 12,
                    ),
                    OwnerPayoutModel(
                        id="pay-seed-2026-10",
                        settlement_id="settle-seed-2026-10",
                        property_id="seed-prop-ballygunge",
                        owner_id="owner-seed-debashis",
                        amount=15120,
                        payment_method="NEFT / IMPS",
                        reference_no="NEFT-PV-884102",
                        paid_by=fin_uid,
                        paid_at_ms=now_ms - 86400_000 * 10,
                    ),
                    OperatingExpenseModel(
                        id="exp-seed-001",
                        property_id="seed-prop-ballygunge",
                        period_month="2026-10",
                        category="attendant_salary",
                        description="Attendant monthly payroll — Raju Das",
                        amount=14000,
                        recorded_by=fin_uid,
                        created_at_ms=now_ms - 86400_000 * 12,
                    ),
                ]
            )

        await session.commit()


def _migrate_booking_event_columns(connection) -> None:
    inspector = inspect(connection)
    if not inspector.has_table("bookings"):
        return
    existing_columns = {
        column["name"] for column in inspector.get_columns("bookings")
    }
    columns = {
        "event_id": "VARCHAR(64)",
        "event_name": "VARCHAR(200)",
        "event_venue": "VARCHAR(240)",
        "event_date": "VARCHAR(120)",
        "event_time": "VARCHAR(120)",
        "vehicle_category": "VARCHAR(24) NOT NULL DEFAULT 'four_wheeler'",
    }
    for column_name, column_type in columns.items():
        if column_name not in existing_columns:
            connection.execute(
                text(f"ALTER TABLE bookings ADD COLUMN {column_name} {column_type}")
            )


def _migrate_concert_payment_columns(connection) -> None:
    inspector = inspect(connection)
    if not inspector.has_table("concert_coordination_payments"):
        return
    existing_columns = {
        column["name"]
        for column in inspector.get_columns("concert_coordination_payments")
    }
    columns = {
        "refund_reason": "TEXT NOT NULL DEFAULT ''",
        "coordination_fee_total": "INTEGER NOT NULL DEFAULT 0",
    }
    for column_name, column_type in columns.items():
        if column_name not in existing_columns:
            connection.execute(
                text(
                    "ALTER TABLE concert_coordination_payments "
                    f"ADD COLUMN {column_name} {column_type}"
                )
            )
