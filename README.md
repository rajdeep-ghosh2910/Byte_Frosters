# ParkView

**Smart parking. Seamless reservations. Smarter management.**

ParkView is a multi-segment smart parking reservation and management platform
for drivers, shopping malls and commercial facilities, private parking partners,
event organisers, and operations teams. It centralizes parking discovery,
reservations, QR-based entry, occupancy monitoring, payments, and analytics.

The platform combines FastAPI, React, PostgreSQL, Redis, WebSockets, OpenCV,
and YOLO/OpenCV-assisted vehicle detection to keep parking availability and
booking operations synchronized.

## Key Features

- Multi-role authentication and dedicated dashboards
- Driver parking search and advance reservations
- 1 km priority search radius, expanding to 2.5 km
- Interactive parking zones and slot selection
- Real-time slot availability with WebSockets
- AI-assisted and human-assisted occupancy management
- QR-based booking confirmation and entry verification
- Online and supported cash-based payment workflows
- Event parking allocation across multiple facilities
- Occupancy, revenue, booking, and event analytics
- Centralized operations for private parking properties

## Platform Segments

### Driver

Drivers can register, manage their profile and vehicles, search by destination,
address, or map position, compare distance and pricing, select a slot, choose a
parking duration, make a payment, and receive a booking ID and QR code.

### Shopping Mall and Facility

Facilities can create and verify locations, configure zones and slots, set
vehicle categories and operating hours, manage reservations, verify QR passes,
and record vehicle entry and exit.

Two occupancy management modes are supported:

1. **AI-assisted:** CCTV feeds processed with OpenCV and YOLO-assisted detection.
2. **Human-assisted:** Attendants update slot occupancy from the operations
   dashboard.

### Private Ownership Partners

Property partners can submit garages, residential parking areas, vacant commercial
plots, unused building parking, or private compounds for verification. ParkView
centrally manages customer allocation, pricing policies, reservations, and daily
operations. Partners can track property utilization, occupancy, bookings, and
settlements.

### Event Organisers

Organisers can create events, add venues and dates, estimate parking demand,
discover nearby facilities, allocate multiple locations, configure event pricing,
publish reservations, and track capacity and attendance.

Event allocation prioritizes parking within 1 km of the venue and expands discovery
to 2.5 km when additional capacity is needed.

## Parking Discovery and Booking

The booking engine searches for suitable parking using the destination, date,
entry time, duration, vehicle category, and parking requirements.

1. The user enters a destination or selects a map location.
2. The user chooses a date, entry time, and parking duration.
3. The backend searches for available parking within 1 km.
4. If capacity is insufficient, the search expands to 2.5 km.
5. Locations are filtered by availability and vehicle compatibility.
6. The user selects a facility and a slot or allocated space.
7. The backend validates availability and creates a temporary hold.
8. Payment or a supported cash booking is processed.
9. The booking is confirmed and a unique QR code is generated.

### Booking Lifecycle

| Status | Description |
| --- | --- |
| `available` | Slot can be reserved |
| `held` | Temporarily reserved during checkout |
| `pending_payment` | Awaiting payment confirmation |
| `confirmed` | Booking successfully created |
| `occupied` | Vehicle has entered |
| `completed` | Parking session finished |
| `cancelled` | Booking cancelled |
| `expired` | Reservation or hold expired |
| `no_show` | Customer did not arrive within the permitted period |

Availability and physical occupancy are maintained separately. A slot may be
physically empty but unavailable because it is reserved or held for another
customer.

## Real-Time Communication

ParkView uses WebSockets for live booking and availability updates across driver,
facility, attendant, organiser, and operations dashboards.

```text
React Frontend
      |
      | WebSocket Connection
      |
FastAPI WebSocket Server
      |
      +---- Authentication
      |
      +---- Connection Manager
      |
      +---- Redis Pub/Sub
      |
      +---- Booking and Parking Services
      |
      +---- PostgreSQL / SQLite
```

Redis Pub/Sub broadcasts distributed events when multiple backend instances
are used. The main event types include:

| Event | Trigger | Receiver |
| --- | --- | --- |
| `slot.updated` | Slot status changes | Users and facilities |
| `availability.updated` | Parking capacity changes | Relevant users |
| `booking.created` | A reservation is created | Facility and operations |
| `booking.confirmed` | Payment is verified | User and facility |
| `booking.cancelled` | A reservation is cancelled | User and facility |
| `vehicle.entered` | A vehicle enters | Facility and attendant |
| `vehicle.exited` | A vehicle exits | Facility and attendant |
| `occupancy.updated` | AI or manual occupancy changes | Facility and operations |
| `event.capacity.updated` | Event allocation changes | Organiser |
| `payment.updated` | Payment status changes | User and operations |

Example slot update:

```json
{
  "event": "slot.updated",
  "data": {
    "parking_id": "PARK001",
    "slot_id": "A12",
    "status": "occupied",
    "available_slots": 19,
    "occupied_slots": 31
  }
}
```

Example booking confirmation:

```json
{
  "event": "booking.confirmed",
  "data": {
    "booking_id": "PV2026001",
    "parking_id": "PARK001",
    "slot_id": "A12",
    "payment_status": "paid",
    "booking_status": "confirmed"
  }
}
```

Production WebSocket connections should use authentication and room-level
authorization, heartbeats, reconnection handling, message validation, and
Redis-backed broadcasting.

## Integration Architecture

See [Integration Architecture](docs/INTEGRATION_ARCHITECTURE.md) for the system
diagram, role access rules, booking lifecycle, Redis keyspace, and data model.

## Requirements

- Node.js and npm
- Python 3.11 or newer
- Python dependencies from `backend/requirements.txt`
- Docker, optionally for PostgreSQL and Redis

By default, the backend uses SQLite at `backend/parkview.db`. PostgreSQL and Redis
can be configured for deployment. Do not commit credentials or local environment
files.

## Run Locally

### macOS or Linux

From the project root:

```bash
python3 -m venv backend/venv
backend/venv/bin/python -m pip install -r backend/requirements.txt
backend/venv/bin/python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

In a second terminal:

```bash
npm install
npm run dev
```

Open the Vite URL printed in the terminal, normally `http://localhost:5173`.
The development server proxies API and WebSocket traffic to
`127.0.0.1:8000`.

### Windows PowerShell

```powershell
py -m venv backend\venv
backend\venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

In a second terminal:

```powershell
npm install
npm run dev
```

## Run with Docker

PostgreSQL and Redis can be started alongside the backend:

```bash
docker compose up --build
```

- API: `http://localhost:8000`
- Swagger UI: `http://localhost:8000/docs`
- WebSocket stream: `ws://localhost:8000/ws/slots`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

## Configuration

Backend environment variables are documented in
[`backend/.env.example`](backend/.env.example). Frontend Google Maps settings are
documented in [`src/.env.example`](src/.env.example).

The demo/local coordination-payment adapter runs in sandbox mode and records
`mock_sandbox` transactions. It does not collect real money.

## Build and Test

Build and type-check the frontend:

```bash
npm run build
```

Run the backend tests:

```bash
cd backend
venv/bin/python -m pytest tests -q
```

On Windows, activate or invoke `backend\venv\Scripts\python.exe` instead.

## Demo Accounts

The demo OTP/password is `482910`.

| Role | Identifier |
| --- | --- |
| Driver | `+91 98300 41290` |
| Event organiser | `riya@milanmela.in` |
| Operations manager | `ops@parkview.in` |
| Finance manager | `finance@parkview.in` |
| Property partner | `partner@parkview.in` |
| Parking attendant | `attendant@parkview.in` |
| Super admin | `admin@parkview.in` |
| AutoCare provider | `autocare@parkview.in` |

## Organizer Payments

The current organizer workflow records coordination fees separately from
attendee parking payments and provider settlements. Before production use,
connect a payment gateway with signed and verified payment and refund callbacks,
configure secrets outside the repository, and validate event and provider
inventory integration.

The B2B stadium quote and contract flow remains unavailable until supplier rates
and inventory are connected; ParkView does not substitute fabricated quotes.
