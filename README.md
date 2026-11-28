# ParkView — One Spatial Parking Platform

Integrated smart parking ecosystem serving **Drivers**, **Pop-up Event Organizers**, **Mall & Commercial Facilities**, **Civic Traffic Authorities**, and the **ParkView Private Parking Network** (*Your Space. Our Management. Shared Growth.*).

---

## Local Setup (After `git pull`)

Both the **Backend API (`:8000`)** and **Frontend Dev Server (`:5173`)** are required for login authentication, Face Verification, QR entry passes, and Private Network features.

### 1. Start the Backend (`http://127.0.0.1:8000`)

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
PYTHONPATH=backend backend/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Start the Frontend (`http://localhost:5173`)

```bash
npm install
npm run dev
```

*(Alternatively, run PostgreSQL + Redis + Backend via `docker compose up -d`.)*

---

## Demo Accounts (OTP / Password: `482910`)

- **Driver**: `+91 98300 41290` (`aarav.sen@kolkata.in`)
- **Event Organizer**: `riya@milanmela.in`
- **Mall / Facility**: `ops@questmall.in`
- **Traffic Authority**: `inspector.roy@ktp.gov.in`
- **Property Partner**: `partner@parkview.in`
- **Parking Attendant**: `attendant@parkview.in`
- **Network Admin**: `admin@parkview.in`
- **AutoCare Crew**: `autocare@parkview.in`
