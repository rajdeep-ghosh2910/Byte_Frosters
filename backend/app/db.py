from __future__ import annotations

import hashlib
import hmac
import json
import time
from typing import AsyncGenerator

from sqlalchemy import func, select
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

        user_count = await session.scalar(select(func.count(UserModel.id)))
        if not user_count:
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
            ]
            for role, ident, name, pw in demo_accounts:
                k = f"{role}:{ident.strip().lower()}"
                uid = f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}"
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

        await session.commit()
