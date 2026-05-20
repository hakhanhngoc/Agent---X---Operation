"""Oracle collector — STUB.

Cài `oracledb` và enable `OracleConnection._USE_REAL = True` để dùng thật.
Pattern: như MySQL/PG collector — query GV$/V$ views, populate topology_raw.
"""

from __future__ import annotations

from ..connectors.base import DBConnection
from ..models.input import DatabaseNodeInput
from ..models.metrics import DBCurrentMetrics
from .base import BaseCollector


class OracleCollector(BaseCollector):
    db_type = "oracle"

    async def collect(
        self, conn: DBConnection, node: DatabaseNodeInput
    ) -> DBCurrentMetrics:
        m = DBCurrentMetrics(node_host=node.host)
        m.collection_errors.append(
            "Oracle collector stub. Cần `pip install 'database-health-agent[oracle]'` "
            "và bật OracleConnection._USE_REAL"
        )
        return m
