"""In-memory history — pilot only."""

from __future__ import annotations

import threading
from collections import OrderedDict

from .models import HealthReport, HistoryItem

MAX_HISTORY = 500


class HistoryStore:
    def __init__(self, max_items: int = MAX_HISTORY) -> None:
        self._lock = threading.Lock()
        self._items: "OrderedDict[str, HealthReport]" = OrderedDict()
        self._max = max_items

    def put(self, report: HealthReport) -> None:
        with self._lock:
            self._items[report.id] = report
            if len(self._items) > self._max:
                self._items.popitem(last=False)

    def get(self, id_: str) -> HealthReport | None:
        with self._lock:
            return self._items.get(id_)

    def delete(self, id_: str) -> bool:
        with self._lock:
            return self._items.pop(id_, None) is not None

    def list_summary(self, limit: int) -> list[HistoryItem]:
        with self._lock:
            items = list(self._items.values())[::-1][:limit]
        return [
            HistoryItem(
                id=r.id,
                ci_id=r.ci_id,
                ci_code=r.ci_code,
                ci_name=r.ci_name,
                overall_status=r.overall_status,
                health_score=r.health_score,
                checked_at=r.checked_at,
                duration_ms=r.duration_ms,
                broker_count=len(r.brokers),
                topic_count=len(r.topics),
                consumer_group_count=len(r.consumer_groups),
                max_lag=max((g.max_lag for g in r.consumer_groups), default=0),
                offline_partitions=sum(t.offline for t in r.topics),
                issue_count=len(r.issues),
            )
            for r in items
        ]

    def count(self) -> int:
        with self._lock:
            return len(self._items)


store = HistoryStore()
