"""Base interfaces cho DB connectors.

Mỗi connector implement context manager async + `fetch(query, *params)` →
list[dict]. Driver native trả về row → tự convert sang dict.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class DBConnectError(Exception):
    """Lỗi kết nối DB — wrap driver-specific exception."""


class DBConnection(ABC):
    """Async context manager wrapping driver connection.

    Usage:
        async with PostgresConnection(host, port, db, user, pwd) as conn:
            rows = await conn.fetch("SELECT * FROM ...")
    """

    db_type: str = "unknown"

    @abstractmethod
    async def __aenter__(self) -> "DBConnection":
        ...

    @abstractmethod
    async def __aexit__(self, exc_type, exc, tb) -> None:
        ...

    @abstractmethod
    async def fetch(self, query: str, *params: Any) -> list[dict[str, Any]]:
        """Run SELECT, trả list of dict (column_name → value)."""

    @abstractmethod
    async def fetchval(self, query: str, *params: Any) -> Any:
        """Run SELECT, trả 1 giá trị scalar (col 0 của row 0)."""

    async def safe_fetch(
        self, query: str, *params: Any, default: list | None = None
    ) -> list[dict[str, Any]]:
        """Như fetch nhưng exception → trả default thay vì raise.

        Dùng cho query có thể fail trên 1 số version (vd extension chưa cài).
        """
        try:
            return await self.fetch(query, *params)
        except Exception:
            return default if default is not None else []

    async def safe_fetchval(self, query: str, *params: Any, default: Any = None) -> Any:
        try:
            return await self.fetchval(query, *params)
        except Exception:
            return default
