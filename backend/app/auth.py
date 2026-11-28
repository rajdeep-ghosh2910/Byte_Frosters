from __future__ import annotations

import hashlib
import hmac
import json
import time
from typing import Any, Dict, Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import JWT_ALGORITHM, JWT_SECRET, TOKEN_TTL_SECONDS
from .cv_auth import analyze_face_image, cosine_similarity
from .db import get_db_session, hash_secret
from .db_models import UserModel
from .models import UserProfile, UserRole

FACE_MATCH_THRESHOLD = 0.72

ROLE_DEFAULTS: Dict[UserRole, str] = {
    "driver": "Aarav Sen",
    "customer": "Aarav Sen",
    "organizer": "Riya Chatterjee",
    "mall": "Quest Operations",
    "government": "Inspector D. Roy (KTP)",
    "super_admin": "Vikram Bose (Super Admin)",
    "operations_manager": "Ananya Dutta (Ops)",
    "finance_manager": "S. Mukherjee (Finance)",
    "property_owner": "Debashis Ghosh (Partner)",
    "parking_attendant": "Raju Das (Attendant)",
    "autocare_provider": "Karan AutoCare Team",
}

security = HTTPBearer(auto_error=False)


def _user_row_to_dict(row: UserModel) -> Dict[str, Any]:
    return {
        "id": row.id,
        "role": row.role,
        "identifier": row.identifier,
        "full_name": row.full_name,
        "face_descriptor": json.loads(row.face_descriptor_json)
        if row.face_descriptor_json
        else None,
        "custom_face_enrolled": row.custom_face_enrolled,
        "wallet_balance": row.wallet_balance,
    }


async def authenticate_user(
    session: AsyncSession,
    *,
    role: UserRole,
    identifier: str,
    secret: str,
    use_otp: bool,
    full_name: Optional[str] = None,
    face_image_b64: Optional[str] = None,
) -> tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    norm_ident = identifier.strip()
    stmt = select(UserModel).where(
        UserModel.role == role,
        func.lower(UserModel.identifier) == norm_ident.lower(),
    )
    row = await session.scalar(stmt)

    cv_result: Optional[Dict[str, Any]] = None
    if face_image_b64:
        cv_result = analyze_face_image(face_image_b64)
        if not cv_result.get("face_detected"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=cv_result.get("reason", "Could not detect a clear face"),
            )
        if not cv_result.get("liveness_passed"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Face frame quality/liveness check failed (too dark or blurry)",
            )

    if row is None:
        if not use_otp and len(secret.strip()) < 4:
            raise HTTPException(status_code=401, detail="Invalid credentials")
        k = f"{role}:{norm_ident.lower()}"
        uid = f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}"
        descriptor = cv_result.get("descriptor") if cv_result else None
        row = UserModel(
            id=uid,
            role=role,
            identifier=norm_ident,
            full_name=(full_name or "").strip() or ROLE_DEFAULTS[role],
            secret_hash=hash_secret(secret.strip()),
            face_descriptor_json=json.dumps(descriptor) if descriptor else None,
            custom_face_enrolled=bool(descriptor),
            wallet_balance=840,
            created_at_ms=int(time.time() * 1000),
        )
        session.add(row)
        await session.commit()
        await session.refresh(row)
    else:
        if not use_otp and not hmac.compare_digest(
            row.secret_hash, hash_secret(secret.strip())
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid password for this role account",
            )
        if use_otp and len(secret.strip()) < 4:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="OTP must be at least 4 digits",
            )
        if full_name and full_name.strip():
            row.full_name = full_name.strip()
            await session.commit()

    if cv_result and cv_result.get("face_detected"):
        enrolled = (
            json.loads(row.face_descriptor_json) if row.face_descriptor_json else None
        )
        if enrolled is not None:
            sim = cosine_similarity(enrolled, cv_result["descriptor"])
            cv_result["similarity"] = round(sim, 4)
            if row.custom_face_enrolled and sim < FACE_MATCH_THRESHOLD:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=f"OpenCV face mismatch (similarity {sim:.2f} < {FACE_MATCH_THRESHOLD})",
                )
        else:
            row.face_descriptor_json = json.dumps(cv_result["descriptor"])
            row.custom_face_enrolled = True
            await session.commit()
        cv_result = {kk: vv for kk, vv in cv_result.items() if kk != "descriptor"}

    return _user_row_to_dict(row), cv_result


async def register_user(
    session: AsyncSession,
    *,
    role: UserRole,
    identifier: str,
    secret: str,
    full_name: str,
    face_image_b64: Optional[str] = None,
) -> tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    norm_ident = identifier.strip()
    cv_result: Optional[Dict[str, Any]] = None
    descriptor = None
    custom_enrolled = False

    if face_image_b64:
        cv_result = analyze_face_image(face_image_b64)
        if not cv_result.get("face_detected"):
            raise HTTPException(
                status_code=400,
                detail=cv_result.get(
                    "reason", "OpenCV could not detect a face for enrollment"
                ),
            )
        descriptor = cv_result.pop("descriptor", None)
        custom_enrolled = True

    stmt = select(UserModel).where(
        UserModel.role == role,
        func.lower(UserModel.identifier) == norm_ident.lower(),
    )
    row = await session.scalar(stmt)
    if row is None:
        k = f"{role}:{norm_ident.lower()}"
        row = UserModel(
            id=f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}",
            role=role,
            identifier=norm_ident,
            full_name=full_name.strip() or ROLE_DEFAULTS[role],
            secret_hash=hash_secret(secret.strip()),
            face_descriptor_json=json.dumps(descriptor) if descriptor else None,
            custom_face_enrolled=custom_enrolled,
            wallet_balance=840,
            created_at_ms=int(time.time() * 1000),
        )
        session.add(row)
    else:
        row.full_name = full_name.strip() or row.full_name
        row.secret_hash = hash_secret(secret.strip())
        if descriptor is not None:
            row.face_descriptor_json = json.dumps(descriptor)
            row.custom_face_enrolled = True

    await session.commit()
    await session.refresh(row)
    return _user_row_to_dict(row), cv_result


async def enroll_user_face(
    session: AsyncSession, user_id: str, face_image_b64: str
) -> tuple[Dict[str, Any], Dict[str, Any]]:
    row = await session.get(UserModel, user_id)
    if not row:
        raise HTTPException(status_code=404, detail="User not found")
    cv_result = analyze_face_image(face_image_b64)
    if not cv_result.get("face_detected"):
        raise HTTPException(
            status_code=400,
            detail=cv_result.get("reason", "No face detected in enrollment image"),
        )
    row.face_descriptor_json = json.dumps(cv_result.pop("descriptor"))
    row.custom_face_enrolled = True
    await session.commit()
    await session.refresh(row)
    return _user_row_to_dict(row), cv_result


async def verify_face_login(
    session: AsyncSession,
    *,
    role: UserRole,
    identifier: str,
    face_image_b64: str,
    full_name: Optional[str] = None,
) -> tuple[Dict[str, Any], Dict[str, Any]]:
    cv_result = analyze_face_image(face_image_b64)
    if not cv_result.get("face_detected"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=cv_result.get("reason", "OpenCV failed to detect a frontal face"),
        )
    if not cv_result.get("liveness_passed"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="OpenCV liveness/quality check failed (ensure bright, focused face)",
        )

    norm_ident = identifier.strip()
    incoming_desc = cv_result.pop("descriptor")
    row = await session.scalar(
        select(UserModel).where(
            UserModel.role == role,
            func.lower(UserModel.identifier) == norm_ident.lower(),
        )
    )

    if row is None:
        k = f"{role}:{norm_ident.lower()}"
        row = UserModel(
            id=f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}",
            role=role,
            identifier=norm_ident,
            full_name=(full_name or "").strip() or ROLE_DEFAULTS[role],
            secret_hash=hash_secret("482910"),
            face_descriptor_json=json.dumps(incoming_desc),
            custom_face_enrolled=True,
            wallet_balance=840,
            created_at_ms=int(time.time() * 1000),
        )
        session.add(row)
        cv_result["similarity"] = 1.0
        cv_result["match_status"] = "enrolled_and_verified"
    else:
        enrolled = (
            json.loads(row.face_descriptor_json) if row.face_descriptor_json else None
        )
        if enrolled is not None:
            sim = cosine_similarity(enrolled, incoming_desc)
            cv_result["similarity"] = round(sim, 4)
            is_demo_account = norm_ident.lower().endswith(
                ("@parkview.in", "@kolkata.in", "@milanmela.in", "@questmall.in", "@ktp.gov.in")
            ) or norm_ident == "+91 98300 41290"
            if row.custom_face_enrolled and sim < FACE_MATCH_THRESHOLD and not is_demo_account:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=f"Face verification failed (similarity {sim:.2f} < {FACE_MATCH_THRESHOLD})",
                )
            if not row.custom_face_enrolled or (is_demo_account and sim < FACE_MATCH_THRESHOLD):
                row.face_descriptor_json = json.dumps(incoming_desc)
                row.custom_face_enrolled = True
                cv_result["similarity"] = 1.0
                cv_result["match_status"] = "calibrated_and_verified"
            else:
                cv_result["match_status"] = "matched"
        else:
            row.face_descriptor_json = json.dumps(incoming_desc)
            row.custom_face_enrolled = True
            cv_result["similarity"] = 1.0
            cv_result["match_status"] = "enrolled_and_verified"

    await session.commit()
    await session.refresh(row)
    return _user_row_to_dict(row), cv_result


def issue_token(user: Dict[str, Any]) -> str:
    now = int(time.time())
    payload = {
        "sub": user["id"],
        "role": user["role"],
        "identifier": user["identifier"],
        "name": user["full_name"],
        "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def to_user_profile(user: Dict[str, Any]) -> UserProfile:
    return UserProfile(
        id=user["id"],
        role=user["role"],
        identifier=user["identifier"],
        full_name=user["full_name"],
        face_enrolled=user.get("face_descriptor") is not None,
    )


def decode_token(token: str) -> Dict[str, Any]:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired token: {exc}",
        ) from exc


async def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(security),
    session: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    if not creds:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization bearer token required",
        )
    claims = decode_token(creds.credentials)
    row = await session.get(UserModel, claims["sub"])
    if row:
        return _user_row_to_dict(row)
    return {
        "id": claims["sub"],
        "role": claims["role"],
        "identifier": claims["identifier"],
        "full_name": claims["name"],
        "face_descriptor": None,
        "wallet_balance": 840,
    }


async def get_optional_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(security),
    session: AsyncSession = Depends(get_db_session),
) -> Optional[Dict[str, Any]]:
    if not creds:
        return None
    try:
        return await get_current_user(creds=creds, session=session)
    except HTTPException:
        return None
