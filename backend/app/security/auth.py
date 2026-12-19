"""Supabase JWT cryptographic verification dependency (ES256 JWKS).

Never logs raw tokens and never trusts client-supplied user identifiers.
"""

import asyncio
from dataclasses import dataclass
from functools import lru_cache
import logging
import threading
import time
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from jwt import PyJWKClient

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: UUID
    email: str | None
    role: str
    session_id: str | None


_jwks_lock = threading.Lock()


@lru_cache
def _get_jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True, lifespan=86400, timeout=15)


def warm_jwks(settings: Settings) -> None:
    supabase_url = settings.NEXT_PUBLIC_SUPABASE_URL.strip().rstrip("/")
    if not supabase_url:
        return
    jwks_url = f"{supabase_url}/auth/v1/.well-known/jwks.json"
    with _jwks_lock:
        try:
            _get_jwk_client(jwks_url).get_jwk_set()
        except Exception as exc:
            logger.warning("Startup JWKS pre-warm deferred: %s", type(exc).__name__)


def verify_supabase_jwt(token: str, settings: Settings) -> AuthenticatedUser:
    supabase_url = settings.NEXT_PUBLIC_SUPABASE_URL.strip().rstrip("/")
    if not supabase_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase authentication endpoint is not configured.",
        )

    jwks_url = f"{supabase_url}/auth/v1/.well-known/jwks.json"
    issuer = f"{supabase_url}/auth/v1"

    try:
        with _jwks_lock:
            jwk_client = _get_jwk_client(jwks_url)
            try:
                signing_key = jwk_client.get_signing_key_from_jwt(token)
            except Exception as jwk_exc:
                if "PyJWKClient" in type(jwk_exc).__name__:
                    time.sleep(0.35)
                    signing_key = jwk_client.get_signing_key_from_jwt(token)
                else:
                    raise
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=issuer,
            leeway=10,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        logger.info("Rejected invalid JWT: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials.",
        ) from exc
    except Exception as exc:
        logger.warning("JWT verification infrastructure error: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication verification temporarily unavailable.",
        ) from exc

    role = str(payload.get("role", ""))
    if role != "authenticated":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Authenticated role required.",
        )

    # Reject anonymous Supabase sign-ins if ever enabled
    if payload.get("is_anonymous") is True:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anonymous sessions are not permitted.",
        )

    try:
        user_uuid = UUID(str(payload["sub"]))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid subject claim in token.",
        ) from exc

    return AuthenticatedUser(
        user_id=user_uuid,
        email=payload.get("email"),
        role=role,
        session_id=payload.get("session_id"),
    )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer authentication token.",
        )
    return await asyncio.to_thread(verify_supabase_jwt, credentials.credentials, settings)
