"""Server-side Supabase client helpers (Storage & Auth admin).

Never exposes SUPABASE_SECRET_KEY to callers or logs.
"""

from functools import lru_cache
import httpx
from supabase import Client, ClientOptions, create_client

from app.core.config import get_settings


@lru_cache
def get_service_supabase_client() -> Client:
    """Return trusted server-side Supabase client using SUPABASE_SECRET_KEY."""
    settings = get_settings()
    url = settings.NEXT_PUBLIC_SUPABASE_URL.strip()
    secret = settings.SUPABASE_SECRET_KEY.get_secret_value().strip()
    if not url or not secret:
        raise RuntimeError("Supabase URL or secret key is not configured.")
    opts = ClientOptions(
        storage_client_timeout=25,
        postgrest_client_timeout=30,
        httpx_client=httpx.Client(timeout=25.0),
    )
    return create_client(url, secret, options=opts)
