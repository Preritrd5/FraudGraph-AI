"""Application configuration and environment validation.

Never logs, prints, or serializes secret values.
"""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_PATH = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    """Validated runtime settings loaded from environment / root .env."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV_PATH) if ROOT_ENV_PATH.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    APP_NAME: str = "FraudGraph AI API"
    APP_VERSION: str = "0.3.0-phase3"
    APP_ENV: Literal["development", "staging", "production", "test"] = "development"
    LOG_LEVEL: str = "INFO"

    NEXT_PUBLIC_APP_URL: str = "http://localhost:3000"
    NEXT_PUBLIC_API_URL: str = "http://localhost:8000"

    NEXT_PUBLIC_SUPABASE_URL: str = Field(default="")
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: str = Field(default="")
    SUPABASE_PROJECT_ID: str = Field(default="")
    SUPABASE_SECRET_KEY: SecretStr = Field(default=SecretStr(""))
    DATABASE_URL: SecretStr = Field(default=SecretStr(""))
    GEMINI_API_KEY: SecretStr = Field(default=SecretStr(""))
    GEMINI_MODEL: str = Field(default="gemini-3.5-flash-lite")
    GEMINI_REQUEST_TIMEOUT_SEC: int = Field(default=45)
    GEMINI_MAX_OUTPUT_TOKENS: int = Field(default=1600)
    GEMINI_MAX_INPUT_CHARS: int = Field(default=4000)
    GEMINI_MAX_HISTORY_MESSAGES: int = Field(default=16)
    GEMINI_RATE_LIMIT_PER_MIN: int = Field(default=15)
    GEMINI_MAX_CONCURRENT_PER_USER: int = Field(default=2)

    @property
    def cors_origins(self) -> list[str]:
        origins = [self.NEXT_PUBLIC_APP_URL.rstrip("/")]
        if self.APP_ENV == "development":
            for local_origin in ("http://localhost:3000", "http://127.0.0.1:3000"):
                if local_origin not in origins:
                    origins.append(local_origin)
        return origins

    def credential_presence(self) -> dict[str, bool]:
        """Return strictly boolean configuration presence without revealing values."""
        return {
            "supabase_url": bool(self.NEXT_PUBLIC_SUPABASE_URL.strip()),
            "supabase_publishable_key": bool(self.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.strip()),
            "supabase_project_id": bool(self.SUPABASE_PROJECT_ID.strip()),
            "supabase_secret_key": bool(self.SUPABASE_SECRET_KEY.get_secret_value().strip()),
            "database_url": bool(self.DATABASE_URL.get_secret_value().strip()),
            "gemini_api_key": bool(self.GEMINI_API_KEY.get_secret_value().strip()),
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()
