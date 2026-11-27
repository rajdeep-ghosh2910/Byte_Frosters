from __future__ import annotations

import hashlib
import hmac
import os
import time
from typing import Any, Dict, Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .cv_auth import analyze_face_image, cosine_similarity, generate_demo_face_image
from .models import UserProfile, UserRole

JWT_SECRET = os.environ.get("PARKVIEW_JWT_SECRET", "parkview-devnexus-secret-key-2026")
JWT_ALGORITHM = "HS256"
TOKEN_TTL_SECONDS = 60 * 60 * 12  # 12 hours
FACE_MATCH_THRESHOLD = 0.72

ROLE_DEFAULTS: Dict[UserRole, str] = {
    "driver": "Aarav Sen",
    "organizer": "Riya Chatterjee",
    "mall": "Quest Operations",
    "government": "Inspector D. Roy (KTP)",
}

security = HTTPBearer(auto_error=False)


def hash_secret(secret: str) -> str:
    return hmac.new(JWT_SECRET.encode("utf-8"), secret.encode("utf-8"), hashlib.sha256).hexdigest()


class AuthStore:
    """In-memory user directory supporting role-based credentials, OTP, and OpenCV face descriptors."""

    def __init__(self) -> None:
        self.users: Dict[str, Dict[str, Any]] = {}
        self._seed_demo_users()

    @staticmethod
    def _key(role: UserRole, identifier: str) -> str:
        return f"{role}:{identifier.strip().lower()}"

    def _seed_demo_users(self) -> None:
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
            k = self._key(role, ident)  # type: ignore[arg-type]
            # Seed synthetic OpenCV face descriptor so demo face-verify works out of the box
            demo_face_b64 = generate_demo_face_image(f"{role}:{name}")
            cv_info = analyze_face_image(demo_face_b64)
            self.users[k] = {
                "id": f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}",
                "role": role,
                "identifier": ident,
                "full_name": name,
                "secret_hash": hash_secret(pw),
                "face_descriptor": cv_info.get("descriptor"),
            }

    def get_user(self, role: UserRole, identifier: str) -> Optional[Dict[str, Any]]:
        return self.users.get(self._key(role, identifier))

    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        for u in self.users.values():
            if u["id"] == user_id:
                return u
        return None

    def authenticate(
        self,
        *,
        role: UserRole,
        identifier: str,
        secret: str,
        use_otp: bool,
        full_name: Optional[str] = None,
        face_image_b64: Optional[str] = None,
    ) -> tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
        norm_ident = identifier.strip()
        k = self._key(role, norm_ident)
        user = self.users.get(k)

        cv_result: Optional[Dict[str, Any]] = None
        if face_image_b64:
            cv_result = analyze_face_image(face_image_b64)
            if not cv_result.get("face_detected"):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=cv_result.get("reason", "OpenCV could not detect a face"),
                )
            if not cv_result.get("liveness_passed"):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="OpenCV frame quality/liveness check failed (too dark or blurry)",
                )

        if user is None:
            # Allow seamless demo/OTP onboarding for valid formatted credentials
            if not use_otp and len(secret.strip()) < 4:
                raise HTTPException(status_code=401, detail="Invalid credentials")
            user = {
                "id": f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}",
                "role": role,
                "identifier": norm_ident,
                "full_name": (full_name or "").strip() or ROLE_DEFAULTS[role],
                "secret_hash": hash_secret(secret.strip()),
                "face_descriptor": cv_result.get("descriptor") if cv_result else None,
            }
            self.users[k] = user
        else:
            if not use_otp and not hmac.compare_digest(user["secret_hash"], hash_secret(secret.strip())):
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
                user["full_name"] = full_name.strip()

        if cv_result and cv_result.get("face_detected"):
            enrolled = user.get("face_descriptor")
            if enrolled is not None:
                sim = cosine_similarity(enrolled, cv_result["descriptor"])
                cv_result["similarity"] = round(sim, 4)
                # Strip raw descriptor vector before returning JSON
                cv_result_out = {kk: vv for kk, vv in cv_result.items() if kk != "descriptor"}
                # If user already had a real face enrolled (non-demo) and doesn't match, deny
                if user.get("custom_face_enrolled") and sim < FACE_MATCH_THRESHOLD:
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail=f"OpenCV face mismatch (similarity {sim:.2f} < {FACE_MATCH_THRESHOLD})",
                    )
            else:
                user["face_descriptor"] = cv_result["descriptor"]
                cv_result_out = {kk: vv for kk, vv in cv_result.items() if kk != "descriptor"}
            cv_result = cv_result_out

        return user, cv_result

    def register(
        self,
        *,
        role: UserRole,
        identifier: str,
        secret: str,
        full_name: str,
        face_image_b64: Optional[str] = None,
    ) -> tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
        norm_ident = identifier.strip()
        k = self._key(role, norm_ident)
        cv_result: Optional[Dict[str, Any]] = None
        descriptor = None
        custom_enrolled = False

        if face_image_b64:
            cv_result = analyze_face_image(face_image_b64)
            if not cv_result.get("face_detected"):
                raise HTTPException(
                    status_code=400,
                    detail=cv_result.get("reason", "OpenCV could not detect a face for enrollment"),
                )
            descriptor = cv_result.pop("descriptor", None)
            custom_enrolled = True

        user = {
            "id": f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}",
            "role": role,
            "identifier": norm_ident,
            "full_name": full_name.strip() or ROLE_DEFAULTS[role],
            "secret_hash": hash_secret(secret.strip()),
            "face_descriptor": descriptor,
            "custom_face_enrolled": custom_enrolled,
        }
        self.users[k] = user
        return user, cv_result

    def enroll_face(self, user_id: str, face_image_b64: str) -> Dict[str, Any]:
        user = self.get_user_by_id(user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        cv_result = analyze_face_image(face_image_b64)
        if not cv_result.get("face_detected"):
            raise HTTPException(
                status_code=400,
                detail=cv_result.get("reason", "No face detected in enrollment image"),
            )
        user["face_descriptor"] = cv_result.pop("descriptor")
        user["custom_face_enrolled"] = True
        return cv_result

    def verify_face_login(
        self,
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
        k = self._key(role, norm_ident)
        user = self.users.get(k)
        incoming_desc = cv_result.pop("descriptor")

        if user is None:
            user = {
                "id": f"usr-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:10]}",
                "role": role,
                "identifier": norm_ident,
                "full_name": (full_name or "").strip() or ROLE_DEFAULTS[role],
                "secret_hash": hash_secret("482910"),
                "face_descriptor": incoming_desc,
                "custom_face_enrolled": True,
            }
            self.users[k] = user
            cv_result["similarity"] = 1.0
            cv_result["match_status"] = "enrolled_and_verified"
        else:
            enrolled = user.get("face_descriptor")
            if enrolled is not None:
                sim = cosine_similarity(enrolled, incoming_desc)
                cv_result["similarity"] = round(sim, 4)
                if user.get("custom_face_enrolled") and sim < FACE_MATCH_THRESHOLD:
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail=f"Face verification failed (similarity {sim:.2f} < {FACE_MATCH_THRESHOLD})",
                    )
                if not user.get("custom_face_enrolled"):
                    # Upgrade demo user's descriptor to their captured live face
                    user["face_descriptor"] = incoming_desc
                    user["custom_face_enrolled"] = True
                    cv_result["match_status"] = "calibrated_and_verified"
                else:
                    cv_result["match_status"] = "matched"
            else:
                user["face_descriptor"] = incoming_desc
                user["custom_face_enrolled"] = True
                cv_result["similarity"] = 1.0
                cv_result["match_status"] = "enrolled_and_verified"

        return user, cv_result


auth_store = AuthStore()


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


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> Dict[str, Any]:
    if not creds:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization bearer token required",
        )
    claims = decode_token(creds.credentials)
    user = auth_store.get_user_by_id(claims["sub"])
    if not user:
        # Rebuild transient user from valid signed JWT
        user = {
            "id": claims["sub"],
            "role": claims["role"],
            "identifier": claims["identifier"],
            "full_name": claims["name"],
            "face_descriptor": None,
        }
    return user


def get_optional_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> Optional[Dict[str, Any]]:
    if not creds:
        return None
    try:
        return get_current_user(creds)
    except HTTPException:
        return None
