"""Oracle connector — STUB.

Pilot không bundle `oracledb` để tránh phải compile/native client.
Khi cần dùng:
  pip install 'database-health-agent[oracle]'
và đổi `_USE_REAL` thành True (hoặc import lazy theo flag env).
"""

from __future__ import annotations

from typing import Any

from .base import DBConnectError, DBConnection

_USE_REAL = False  # bật khi đã pip install oracledb


class OracleConnection(DBConnection):
    db_type = "oracle"

    def __init__(
        self,
        host: str,
        port: int,
        user: str,
        password: str,
        service_name: str | None = None,
        sid: str | None = None,
        connect_timeout: int = 10,
        query_timeout: int = 30,
    ) -> None:
        self.host = host
        self.port = port
        self.user = user
        self.password = password
        self.service_name = service_name
        self.sid = sid
        self.connect_timeout = connect_timeout
        self.query_timeout = query_timeout
        self._conn: Any = None

    async def __aenter__(self) -> "OracleConnection":
        if not _USE_REAL:
            raise DBConnectError(
                "Oracle connector chưa enable. Cài đặt: "
                "pip install 'database-health-agent[oracle]' và set _USE_REAL=True"
            )
        # Implementation thực:
        # import oracledb
        # dsn = oracledb.makedsn(self.host, self.port,
        #                       service_name=self.service_name, sid=self.sid)
        # self._conn = await asyncio.to_thread(
        #     oracledb.connect, user=..., password=..., dsn=dsn
        # )
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        if self._conn is not None:
            try:
                self._conn.close()
            except Exception:
                pass

    async def fetch(self, query: str, *params: Any) -> list[dict[str, Any]]:
        raise DBConnectError("Oracle connector stub — chưa enable thật")

    async def fetchval(self, query: str, *params: Any) -> Any:
        raise DBConnectError("Oracle connector stub — chưa enable thật")
