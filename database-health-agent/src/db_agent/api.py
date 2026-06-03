"""FastAPI service — POST /check, GET /history.

Pilot in-memory ring buffer 50 entries (giống Server Agent).
"""

from __future__ import annotations

import os
import threading
import uuid
from collections import OrderedDict
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .agent.graph import DatabaseClusterAgent
from .connectors.base import DBConnectError
from .models.input import DatabaseClusterInput
from .models.output import DatabaseClusterHealthReport
from .probe import DatabaseProbeInput, DatabaseProbeResult, probe_database

load_dotenv()

HISTORY_LIMIT = 50

app = FastAPI(
    title="Database Health Check Agent",
    description="HTTP service for cluster-aware DB health checks (PG, MySQL, MariaDB, Oracle).",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("AGENT_CORS_ORIGINS", "*").split(","),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

_agent = DatabaseClusterAgent()
_history: "OrderedDict[str, _HistoryEntry]" = OrderedDict()
_lock = threading.Lock()


class _HistoryEntry(BaseModel):
    id: str
    cluster_name: str
    db_type: str
    topology: str
    checked_at: datetime
    cluster_status: str
    cluster_health_score: int
    duration_seconds: float
    report: DatabaseClusterHealthReport


class HistorySummary(BaseModel):
    id: str
    cluster_name: str
    db_type: str
    topology: str
    checked_at: datetime
    cluster_status: str
    cluster_health_score: int
    duration_seconds: float
    node_count: int
    issue_count: int


def _summarize(e: _HistoryEntry) -> HistorySummary:
    return HistorySummary(
        id=e.id,
        cluster_name=e.cluster_name,
        db_type=e.db_type,
        topology=e.topology,
        checked_at=e.checked_at,
        cluster_status=e.cluster_status,
        cluster_health_score=e.cluster_health_score,
        duration_seconds=e.duration_seconds,
        node_count=len(e.report.node_reports),
        issue_count=len(e.report.cluster_issues)
        + sum(len(n.issues) for n in e.report.node_reports),
    )


def _push(report: DatabaseClusterHealthReport) -> str:
    eid = uuid.uuid4().hex
    entry = _HistoryEntry(
        id=eid,
        cluster_name=report.cluster_name,
        db_type=report.db_type,
        topology=report.topology,
        checked_at=report.check_timestamp,
        cluster_status=report.cluster_status.status,
        cluster_health_score=report.cluster_health_score,
        duration_seconds=report.check_duration_seconds,
        report=report,
    )
    with _lock:
        _history[eid] = entry
        while len(_history) > HISTORY_LIMIT:
            _history.popitem(last=False)
    return eid


class CheckResponse(BaseModel):
    history_id: str
    report: DatabaseClusterHealthReport


@app.get("/healthz")
def healthz() -> dict:
    return {"status": "ok", "history_count": len(_history)}


@app.post("/check", response_model=CheckResponse)
async def check(ci: DatabaseClusterInput) -> CheckResponse:
    report = await _agent.check(ci)
    hid = _push(report)
    return CheckResponse(history_id=hid, report=report)


@app.post("/probe", response_model=DatabaseProbeResult)
async def probe(req: DatabaseProbeInput) -> DatabaseProbeResult:
    """Connect tới DB → lấy version/edition/dbname/topology hint cho button
    "Lấy cấu hình tự động" trên form khai báo Database CI. Không lưu history,
    không lưu credential — chạy 1 lần rồi quên.
    """
    try:
        return await probe_database(req)
    except DBConnectError as e:
        raise HTTPException(status_code=502, detail=f"db_unreachable: {e}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"probe_error: {e}")


@app.get("/history", response_model=list[HistorySummary])
def list_history(limit: int = 20) -> list[HistorySummary]:
    if limit < 1 or limit > HISTORY_LIMIT:
        raise HTTPException(400, f"limit phải trong [1, {HISTORY_LIMIT}]")
    with _lock:
        items = list(_history.values())
    items.sort(key=lambda e: e.checked_at, reverse=True)
    return [_summarize(e) for e in items[:limit]]


@app.get("/history/{history_id}", response_model=DatabaseClusterHealthReport)
def get_history_item(history_id: str) -> DatabaseClusterHealthReport:
    with _lock:
        entry = _history.get(history_id)
    if entry is None:
        raise HTTPException(404, f"Không tìm thấy history {history_id}")
    return entry.report


@app.delete("/history/{history_id}")
def delete_history_item(history_id: str) -> dict:
    with _lock:
        if _history.pop(history_id, None) is None:
            raise HTTPException(404, f"Không tìm thấy history {history_id}")
    return {"deleted": history_id}


def run() -> None:
    import uvicorn

    host = os.getenv("AGENT_HOST", "0.0.0.0")
    port = int(os.getenv("AGENT_PORT", "8002"))
    uvicorn.run("db_agent.api:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    run()
