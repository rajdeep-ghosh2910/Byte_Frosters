from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# Production PostgreSQL URL example:
#   postgresql+asyncpg://parkview:parkview@localhost:5432/parkview
# Local zero-config persistent fallback uses SQLite (same SQLAlchemy 2.0 async ORM):
DEFAULT_SQLITE_PATH = BASE_DIR / "parkview.db"
DATABASE_URL = os.environ.get(
    "DATABASE_URL", f"sqlite+aiosqlite:///{DEFAULT_SQLITE_PATH}"
)

# Production Redis URL example:
#   redis://localhost:6379/0
REDIS_URL = os.environ.get("REDIS_URL", "")

JWT_SECRET = os.environ.get("PARKVIEW_JWT_SECRET", "parkview-devnexus-secret-key-2026")
JWT_ALGORITHM = "HS256"
TOKEN_TTL_SECONDS = 60 * 60 * 12

CHECKOUT_LOCK_TTL_SECONDS = int(os.environ.get("CHECKOUT_LOCK_TTL_SECONDS", "120"))
HOLD_DURATION_SECONDS = int(os.environ.get("HOLD_DURATION_SECONDS", str(15 * 60)))
FAST_HOLD_DURATION_SECONDS = 30
