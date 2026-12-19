"""PostgreSQL asyncpg connection pool with automatic Supavisor IPv4 pooler fallback.

Never logs or exposes raw DATABASE_URL credentials.
"""

import asyncio
import logging
import socket
import urllib.parse
from typing import Any

import asyncpg

from app.core.config import Settings

logger = logging.getLogger(__name__)

# Known Supavisor region fallback if direct db.<ref>.supabase.co resolves only to IPv6 on an IPv4 host
DEFAULT_POOLER_HOST = "aws-0-ap-southeast-2.pooler.supabase.com"


def _tcp_reachable(hostname: str, target_port: int, timeout: float = 2.5) -> bool:
    try:
        for fam, socktype, proto, _, sockaddr in socket.getaddrinfo(
            hostname, target_port, proto=socket.IPPROTO_TCP
        )[:3]:
            s = socket.socket(fam, socktype, proto)
            s.settimeout(timeout)
            try:
                s.connect(sockaddr)
                return True
            except OSError:
                continue
            finally:
                s.close()
    except OSError:
        return False
    return False


class PostgresPoolManager:
    """Manages a bounded asyncpg connection pool for FastAPI lifespan."""

    def __init__(self) -> None:
        self.pool: asyncpg.Pool | None = None
        self.connection_mode: str = "uninitialized"

    async def initialize(self, settings: Settings) -> None:
        raw_dsn = settings.DATABASE_URL.get_secret_value().strip()
        if not raw_dsn:
            self.connection_mode = "unconfigured"
            return

        parsed = urllib.parse.urlparse(raw_dsn)
        host = parsed.hostname or ""
        port = parsed.port or 5432
        user = urllib.parse.unquote(parsed.username or "postgres")
        password = urllib.parse.unquote(parsed.password or "")
        database = (parsed.path or "/postgres").lstrip("/") or "postgres"

        # Test whether direct hostname has a reachable address family on this host
        use_pooler = False
        try:
            infos = socket.getaddrinfo(host, port, proto=socket.IPPROTO_TCP)
            if not any(info[0] == socket.AF_INET for info in infos) or not _tcp_reachable(host, port, timeout=2.5):
                use_pooler = True
        except socket.gaierror:
            use_pooler = True

        if use_pooler and settings.SUPABASE_PROJECT_ID.strip():
            proj = settings.SUPABASE_PROJECT_ID.strip()
            pooler_port = 5432 if _tcp_reachable(DEFAULT_POOLER_HOST, 5432, timeout=2.5) else 6543
            self.pool = await asyncpg.create_pool(
                host=DEFAULT_POOLER_HOST,
                port=pooler_port,
                user=f"postgres.{proj}",
                password=password,
                database=database,
                ssl="require",
                min_size=0,
                max_size=10,
                max_inactive_connection_lifetime=20.0,
                command_timeout=60.0,
                statement_cache_size=0,  # Required for Supavisor / PgBouncer safety
            )
            self.connection_mode = (
                "supavisor_ipv4_pooler"
                if pooler_port == 5432
                else "supavisor_ipv4_pooler_6543"
            )
            logger.info("PostgreSQL pool initialized via Supavisor IPv4 pooler (port %d).", pooler_port)
        else:
            self.pool = await asyncpg.create_pool(
                host=host,
                port=port,
                user=user,
                password=password,
                database=database,
                ssl="require",
                min_size=0,
                max_size=10,
                max_inactive_connection_lifetime=20.0,
                command_timeout=60.0,
                statement_cache_size=0,
            )
            self.connection_mode = "direct_postgres"
            logger.info("PostgreSQL pool initialized via direct DSN.")

    async def close(self) -> None:
        if self.pool is not None:
            try:
                await asyncio.wait_for(self.pool.close(), timeout=4.0)
            except asyncio.TimeoutError:
                self.pool.terminate()
            self.pool = None
            self.connection_mode = "closed"

    async def check_connectivity(self) -> tuple[bool, dict[str, Any]]:
        if self.pool is None:
            return False, {"mode": self.connection_mode, "tables_present": 0}
        transient = (
            ConnectionResetError,
            OSError,
            asyncpg.PostgresConnectionError,
            asyncpg.InterfaceError,
        )
        for attempt in range(2):
            try:
                async with self.pool.acquire() as conn:
                    val = await conn.fetchval("SELECT 1")
                    tbl_cnt = await conn.fetchval(
                        "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'"
                    )
                    return val == 1, {"mode": self.connection_mode, "tables_present": int(tbl_cnt)}
            except transient:
                if attempt == 0 and self.pool is not None:
                    try:
                        await self.pool.expire_connections()
                    except Exception:
                        pass
                    continue
                raise
        return False, {"mode": self.connection_mode, "tables_present": 0}


db_manager = PostgresPoolManager()
