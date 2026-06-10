"""In-memory history store. Pilot only — restart sẽ mất."""

from __future__ import annotations

import threading
from collections import OrderedDict
from typing import Iterator

from .models import HealthReport, HistoryItem

MAX_HISTORY = 500


class HistoryStore:
    """Thread-safe LRU-ish store. Insert mới ở cuối, evict đầu khi vượt cap."""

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
            # Newest first
            items = list(self._items.values())[::-1][:limit]
        return [
            HistoryItem(
                id=r.id,
                ci_id=r.ci_id,
                ci_code=r.ci_code,
                ci_name=r.ci_name,
                profile=r.profile,
                overall_status=r.overall_status,
                health_score=r.health_score,
                checked_at=r.checked_at,
                duration_ms=r.duration_ms,
                issue_count=len(r.issues),
            )
            for r in items
        ]

    def count(self) -> int:
        with self._lock:
            return len(self._items)

    def __iter__(self) -> Iterator[HealthReport]:
        with self._lock:
            return iter(list(self._items.values()))


# Module-level singleton instance
store = HistoryStore()
