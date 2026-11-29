# ParkView

ParkView is a smart-parking platform with driver booking and QR passes, organizer
concert management, a private parking network, property onboarding, AutoCare,
facility operations, and a B2B event-parking workspace.

The organizer concert workflow lives in the existing organizer portal. It supports
concert drafts and approval, operations-controlled provider allocation, capacity
tracking, booking analytics, coordination-fee payment records, invoices, and
capacity or cancellation requests. Organizers pay only the coordination fee on
confirmed spaces. Attendee parking payments and provider settlements remain
separate.

## Requirements

- Node.js and npm
- Python 3.11 or newer
- The Python dependencies in `backend/requirements.txt`

By default, the backend uses SQLite at `backend/parkview.db`; PostgreSQL and Redis
can be configured for deployment. Do not commit credentials or local environment
files.

## Run locally (Windows PowerShell)

From the project root:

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

Open the Vite URL printed in the terminal (normally `http://localhost:5173`).
The development server proxies API and WebSocket traffic to `127.0.0.1:8000`.

The production frontend can be type-checked and built with:

```powershell
npm run build
```

Backend application tests:

```powershell
Set-Location backend
venv\Scripts\python.exe -m pytest tests -q
```

## Demo accounts

The demo OTP/password is `482910`.

| Role | Identifier |
| --- | --- |
| Driver | `+91 98300 41290` |
| Event organizer | `riya@milanmela.in` |
| Operations manager | `ops@parkview.in` |
| Finance manager | `finance@parkview.in` |
| Property partner | `partner@parkview.in` |
| Parking attendant | `attendant@parkview.in` |
| Super admin | `admin@parkview.in` |
| AutoCare provider | `autocare@parkview.in` |

## Organizer coordination payments

The local coordination-payment adapter runs in sandbox mode and creates
`mock_sandbox` transaction records. It does not collect real money. Before
production use, connect a payment gateway with signed/verified payment and refund
callbacks, configure secrets outside the repository, and validate the event and
provider inventory integration.

The B2B stadium quote and contract flow remains unavailable until supplier rates
and inventory are connected; ParkView does not substitute fabricated quotes.
