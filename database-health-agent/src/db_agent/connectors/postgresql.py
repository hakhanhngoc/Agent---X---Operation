"""PostgreSQL connector — asyncpg."""

from __future__ import annotations

import asyncio
from typing import Any

import asyncpg

from .base import DBConnectError, DBConnection


class PostgresConnection(DBConnection):
    db_type = "postgresql"

    def __init__(
        self,
        host: str,
        port: int,
        database: str,
        user: str,
        password: str,
        connect_timeout: int = 10,
        query_timeout: int = 30,
    ) -> None:
        self.host = host
        self.port = port
        self.database = database
        self.user = user
        self.password = password
        self.connect_timeout = connect_timeout
        self.query_timeout = query_timeout
        self._conn: asyncpg.Connection | None = None

    async def __aenter__(self) -> "PostgresConnection":
        try:
            self._conn = await asyncio.wait_for(
                asyncpg.connect(
                    host=self.host,
                    port=self.port,
                    database=self.database,
                    user=self.user,
                    password=self.password,
                ),
                timeout=self.connect_timeout,
            )
            # Mặc định query timeout
            await self._conn.execute(
                f"SET statement_timeout = {self.query_timeout * 1000}"
            )
        except (asyncio.TimeoutError, OSError, asyncpg.PostgresError) as e:
            raise DBConnectError(f"Postgres connect failed @ {self.host}:{self.port}: {e}") from e
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        if self._conn is not None:
            try:
                await self._conn.close()
            except Exception:
                pass
            self._conn = None

    async def fetch(self, query: str, *params: Any) -> list[dict[str, Any]]:
        if self._conn is None:
            raise DBConnectError("Connection chưa mở")
        rows = await self._conn.fetch(query, *params)
        return [dict(r) for r in rows]

    async def fetchval(self, query: str, *params: Any) -> Any:
        if self._conn is None:
            raise DBConnectError("Connection chưa mở")
        return await self._conn.fetchval(query, *params)
