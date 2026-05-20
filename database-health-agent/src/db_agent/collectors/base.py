"""Base collector — interface chung cho mỗi DB-type collector.

Mỗi `BaseCollector` nhận DBConnection đã mở, chạy danh sách query →
trả về `DBCurrentMetrics` chuẩn hoá. Topology-specific data lưu trong
`metrics.topology_raw` cho topology analyzer parse sau.
"""

from __future__ import annotations

from abc import ABC, abstractmethod

from ..connectors.base import DBConnection
from ..models.input import DatabaseNodeInput
from ..models.metrics import DBCurrentMetrics


class BaseCollector(ABC):
    db_type: str = "unknown"

    @abstractmethod
    async def collect(
        self, conn: DBConnection, node: DatabaseNodeInput
    ) -> DBCurrentMetrics:
        """Chạy toàn bộ queries, build DBCurrentMetrics."""
