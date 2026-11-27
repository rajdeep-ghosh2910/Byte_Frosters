# ParkView Integration Architecture

Backend integration architecture covering the four portals (**Driver · Organizer · Mall · Government**), **Booking Service** (slot validation + expiry), **PostgreSQL** persistent storage, **Redis** live parking availability & distributed slot locks, and **FastAPI REST + WebSocket + OpenCV** endpoints.

---

## High-Level System Architecture

```mermaid
flowchart LR
  subgraph Portals["Frontend Portals (Collaborator UI)"]
    D["Driver Portal"]
    O["Event Organizer Portal"]
    M["Mall / Facility Portal"]
    G["Government (Traffic Authority) Portal"]
  end

  subgraph API["FastAPI Gateway (:8000)"]
    AUTH["Auth + OpenCV Face Verify"]
    BOOK["Booking Service (Slot Validation + Expiry)"]
    ROLES["Role Services (Driver / Organizer / Mall / Govt)"]
    CV["OpenCV Slot Vision Worker"]
    WS["WebSocket Hub (/ws/slots)"]
  end

  subgraph Data["Data & Real-Time Layer"]
    PG[("PostgreSQL (Persistent Data)")]
    RD[("Redis (Live Availability, SET NX EX Locks, Pub/Sub)")]
  end

  D & O & M & G -->|REST /api/v1/* + Bearer JWT| API
  D & O & M & G <-->|WebSocket /ws/slots| WS
  AUTH --> PG
  ROLES --> PG
  ROLES --> RD
  BOOK -->|Validate + Persist| PG
  BOOK -->|Atomic Lock + TTL + Cache| RD
  BOOK -->|Broadcast Events| RD
  RD -->|Pub/Sub parkview:events| WS
  CV -->|Bay Occupancy Sync| PG
  CV -->|Live Counts| RD
```

---

## 1. Role-Based Portals & Access Rules

| Role | Capabilities | Visibility & Guardrails |
| :--- | :--- | :--- |
| **Driver** | Discover lots, read live Redis availability, acquire 120s checkout locks, pay 1st-hr min for 15-min arrival holds, check in (`arrive`), exit with extra-time billing, wallet top-up. | Sees **all** zones (`mall`, `event`, and `govt` `drivers_only` zones). |
| **Organizer** | Create pop-up events, save AR/captured slot grids (`PUT /api/v1/organizer/events/{location_id}/zone`), block/unblock slots (`POST /api/v1/organizer/slots/toggle-block`). | Cannot view or book `govt` (`drivers_only`) zones. |
| **Mall** | Connect RTSP/IP cameras (`POST /api/v1/mall/cameras`), run OpenCV bay occupancy detection (`POST /api/v1/vision/detect-slots`), adjust base & peak multiplier pricing (`POST /api/v1/mall/pricing`). | Cannot view or book `govt` (`drivers_only`) zones. |
| **Government** | Inspect traffic-signal CCTV (`GET /api/v1/govt/cameras`), publish municipal roadside zones (`POST /api/v1/govt/zones`). | Publishing enforced strictly for `role == "government"`; published zones carry `visibleTo = "drivers_only"`. |

---

## 2. Booking Service: Slot Validation + Expiry Lifecycle

Implemented in [`backend/app/services/booking_service.py`](../backend/app/services/booking_service.py):

1. **Slot Validation (`_get_validated_entities` + lock checks)**:
   - Verifies location, zone, and slot exist in PostgreSQL (`404` otherwise).
   - Enforces `drivers_only` visibility rule (`403` for non-drivers on govt zones).
   - Reaps any stale expired `held` slot before checking status.
   - Rejects `blocked` or `taken` slots (`409 Conflict`).
   - Rejects slots held by a different `holder_id` (`409 Conflict`) or mismatched `lock_id`.
2. **Two-Phase Temporary Slot Lock**:
   - **Phase A — Pre-checkout Lock (`POST /api/v1/locks`)**: Acquires atomic Redis key `parkview:lock:{locationId}:{zoneId}:{slotId}` with `SET ... NX EX 120` and persists `status = "held"`, `held_until_ms`, `locked_by_user_id`, `active_lock_id` in `parking_slots`. Released explicitly via `DELETE /api/v1/locks/{lockId}` (atomic Lua ownership check) or on TTL expiry.
   - **Phase B — Paid Arrival Hold (`POST /api/v1/bookings`)**: Upgrades lock TTL to `900s` (15 minutes, or `30s` when `hold_speed_multiplier=30`), persists `BookingModel` (`phase = "holding"`), and updates Redis live availability.
3. **Arrival, Exit & Expiry Reaper**:
   - **Arrival (`POST /api/v1/bookings/{id}/arrive`)**: Clears temporary lock, sets `slot.status = "taken"`, `booking.phase = "active"`.
   - **Exit (`POST /api/v1/bookings/{id}/exit`)**: Computes extra minutes past the prepaid 1st hour, records a `WalletTransactionModel` debit, releases slot to `available`, and increments Redis `availableSpots`.
   - **Expiry Reaper (`_lock_expiry_reaper`)**: Runs every `1s` in FastAPI lifespan, finds `parking_slots` where `held_until_ms <= now_ms`, frees them in PostgreSQL + Redis, marks linked `holding` bookings `expired`, and emits `lock_expired` over WebSocket.

---

## 3. PostgreSQL Schema (`backend/app/db_models.py`)

- `users`: role-scoped accounts (`UniqueConstraint(role, identifier)`), hashed secrets, OpenCV face descriptors, persistent `wallet_balance`.
- `wallet_transactions`: persistent credit/debit ledger linked to `users.id`.
- `parking_locations` -> `parking_zones` -> `parking_slots`: normalized spatial hierarchy with `version` and lock metadata (`held_until_ms`, `locked_by_user_id`, `active_lock_id`).
- `bookings`: persistent booking & billing records across `holding`, `active`, `expired`, `completed`.
- `organizer_events`, `mall_cameras`, `traffic_signal_cams`: operational records for Organizer, Mall, and Government portals.

When `DATABASE_URL` is set (see [`docker-compose.yml`](../docker-compose.yml)), SQLAlchemy uses `postgresql+asyncpg://...`. When unset for zero-config local dev, it defaults to persistent SQLite (`sqlite+aiosqlite:///backend/parkview.db`) using the exact same async ORM models.

---

## 4. Redis Keyspace & Live Parking Availability (`backend/app/redis_layer.py`)

- `parkview:lock:{locationId}:{zoneId}:{slotId}` — JSON lock payload with Redis `EX` TTL (`SET ... NX EX`).
- `parkview:availability:{locationId}` — Redis Hash (`totalSpots`, `availableSpots`, `pricePerHour`, `peakMultiplier`, `visibleTo`, `updatedAt`) queried by `GET /api/v1/availability`.
- `parkview:slots:{locationId}:{zoneId}` — Redis Hash mapping `slotId -> status` for O(1) bay lookups.
- `parkview:events` — Redis Pub/Sub channel publishing `slot_locked`, `slot_unlocked`, `lock_expired`, `slot_updated`, `location_added`, `location_updated`, `pricing_updated`, and `vision_update` to `/ws/slots`.

---

## 5. Running with Docker (PostgreSQL + Redis + FastAPI)

```bash
docker compose up --build
```

- FastAPI + Swagger UI: `http://localhost:8000/docs`
- WebSocket stream: `ws://localhost:8000/ws/slots`
- PostgreSQL: `localhost:5432` (`parkview` / `parkview`)
- Redis: `localhost:6379`
