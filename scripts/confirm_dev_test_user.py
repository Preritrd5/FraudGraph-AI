"""Authorized administrative utility to confirm a named development test account.

Security & Governance Boundaries:
- Executes ONLY via local server-side CLI using SUPABASE_SECRET_KEY from `.env`.
- Never exposed as a web/API route and never confirms all accounts in bulk.
- Only confirms an explicitly specified email address (`--email`).
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

import httpx

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings  # noqa: E402


def confirm_single_dev_user(target_email: str) -> None:
    clean_email = target_email.strip().lower()
    if not clean_email or "@" not in clean_email:
        raise ValueError("A valid explicit --email address is required.")

    settings = get_settings()
    base_url = settings.SUPABASE_URL.rstrip("/")
    secret = settings.SUPABASE_SECRET_KEY.get_secret_value()
    headers = {
        "apikey": secret,
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json",
    }

    with httpx.Client(timeout=20.0) as client:
        # Look up targeted user through official Supabase Auth Admin API
        page = 1
        found_user: dict | None = None
        while page <= 20:
            resp = client.get(
                f"{base_url}/auth/v1/admin/users",
                headers=headers,
                params={"page": page, "per_page": 100},
            )
            resp.raise_for_status()
            users = resp.json().get("users", [])
            if not users:
                break
            for u in users:
                if (u.get("email") or "").strip().lower() == clean_email:
                    found_user = u
                    break
            if found_user is not None:
                break
            page += 1

        if found_user is None:
            raise LookupError(f"No Supabase auth user found matching email: {clean_email}")

        uid = found_user["id"]
        if found_user.get("email_confirmed_at"):
            print(f"Account already confirmed: {clean_email} (id={uid})")
            return

        upd = client.put(
            f"{base_url}/auth/v1/admin/users/{uid}",
            headers=headers,
            json={"email_confirm": True},
        )
        upd.raise_for_status()
        confirmed_at = upd.json().get("email_confirmed_at")
        print(f"Confirmed development test account: {clean_email} (id={uid}, email_confirmed_at={confirmed_at})")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Confirm a specific development test user in Supabase Auth via Admin API."
    )
    parser.add_argument("--email", required=True, help="Exact email of the test user to confirm")
    args = parser.parse_args()
    confirm_single_dev_user(args.email)


if __name__ == "__main__":
    main()
