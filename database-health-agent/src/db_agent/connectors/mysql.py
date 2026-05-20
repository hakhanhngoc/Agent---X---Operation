"""MySQL / MariaDB connector — aiomysql.

Cùng driver phục vụ cả MySQL và MariaDB (cùng wire protocol).
Phân biệt qua VERSION() string ở collector.
"""

from __future__ import annotations

import asyncio
from typing import Any

import aiomysql

from .base import DBConnectError, DBConnection


class MySQLConnection(DBConnection):
    db_type = "mysql"

    def __init__(
        self,
        host: str,
        port: int,
        user: str,
        password: str,
        database: str | None = None,
        connect_timeout: int = 10,
        query_timeout: int = 30,
    ) -> None:
        self.host = host
        self.port = port
        self.user = user
        self.password = password
        self.database = database
        self.connect_timeout = connect_timeout
        self.query_timeout = query_timeout
        self._conn: Any = None

    async def __aenter__(self) -> "MySQLConnection":
        try:
            self._conn = await asyncio.wait_for(
                aiomysql.connect(
                    host=self.host,
                    port=self.port,
                    user=self.user,
                    password=self.password,
                    db=self.database,
                    autocommit=True,
                    charset="utf8mb4",
                ),
                timeout=self.connect_timeout,
            )
            # Set query timeout (MySQL 5.7.4+ / MariaDB 10.1.1+)
            try:
                async with self._conn.cursor() as cur:
                    await cur.execute(
                        f"SET SESSION max_statement_time = {self.query_timeout}"
                    )
            except Exception:
                # MariaDB syntax khác — không block
                pass
        except (asyncio.TimeoutError, OSError, aiomysql.Error) as e:
            raise DBConnectError(f"MySQL connect failed @ {self.host}:{self.port}: {e}") from e
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        if self._conn is not None:
            try:
                self._conn.close()
                await self._conn.ensure_closed()
            except Exception:
                pass
            self._conn = None

    async def fetch(self, query: str, *params: Any) -> list[dict[str, Any]]:
        if self._conn is None:
            raise DBConnectError("Connection chưa mở")
        async with self._conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(query, params or None)
            rows = await cur.fetchall()
        return [dict(r) for r in rows]

    async def fetchval(self, query: str, *params: Any) -> Any:
        if self._conn is None:
            raise DBConnectError("Connection chưa mở")
        async with self._conn.cursor() as cur:
            await cur.execute(query, params or None)
            row = await cur.fetchone()
        return row[0] if row else None
