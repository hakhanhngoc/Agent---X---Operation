"""FastAPI service expose agent qua HTTP.

Endpoints:
- POST /check        — run check trên 1 server, trả ServerHealthReport (đồng bộ)
- GET  /history      — list các lần check gần nhất (ring buffer 50 entries)
- GET  /history/{id} — full report 1 lần check
- GET  /healthz      — liveness probe

Lưu ý: history chỉ in-memory, restart service mất sạch. Credential KHÔNG được lưu
(chỉ giữ summary: ip/hostname/timestamp/status/score).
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

from .agent.chat import handle_chat
from .agent.graph import ServerAgent
from .collector.ssh_client import SSHConnectError
from .models.input import ServerInput
from .models.output import ServerHealthReport
from .probe import ServerProbeResult, probe_server
from .app_scan import AppScanResult, scan_apps
from .docker_inspect import DockerDetailResult, docker_detail

load_dotenv()

HISTORY_LIMIT = 50

app = FastAPI(
    title="Server Health Check Agent",
    description="HTTP service wrapping the LangGraph-based server health agent.",
    version="0.1.0",
)

# Cho phép FE dev call thẳng (production sẽ route qua nginx).
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("AGENT_CORS_ORIGINS", "*").split(","),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

_agent = ServerAgent()
_history: "OrderedDict[str, _HistoryEntry]" = OrderedDict()
_lock = threading.Lock()


class _HistoryEntry(BaseModel):
    id: str
    server_ip: str
    hostname: str | None
    checked_at: datetime
    overall_status: str
    health_score: int
    duration_seconds: float
    report: ServerHealthReport


class HistorySummary(BaseModel):
    id: str
    server_ip: str
    hostname: str | None
    checked_at: datetime
    overall_status: str
    health_score: int
    duration_seconds: float
    issue_count: int


def _summarize(entry: _HistoryEntry) -> HistorySummary:
    return HistorySummary(
        id=entry.id,
        server_ip=entry.server_ip,
        hostname=entry.hostname,
        checked_at=entry.checked_at,
        overall_status=entry.overall_status,
        health_score=entry.health_score,
        duration_seconds=entry.duration_seconds,
        issue_count=len(entry.report.issues),
    )


def _push_history(report: ServerHealthReport) -> str:
    entry_id = uuid.uuid4().hex
    entry = _HistoryEntry(
        id=entry_id,
        server_ip=report.server_ip,
        hostname=report.hostname,
        checked_at=report.check_timestamp,
        overall_status=report.overall_status,
        health_score=report.health_score,
        duration_seconds=report.check_duration_seconds,
        report=report,
    )
    with _lock:
        _history[entry_id] = entry
        while len(_history) > HISTORY_LIMIT:
            _history.popitem(last=False)
    return entry_id


# =========================================================================
# Routes
# =========================================================================

class CheckResponse(BaseModel):
    history_id: str
    report: ServerHealthReport


@app.get("/healthz")
def healthz() -> dict:
    return {"status": "ok", "history_count": len(_history)}


@app.post("/check", response_model=CheckResponse)
async def check(server: ServerInput) -> CheckResponse:
    report = await _agent.check(server)
    history_id = _push_history(report)
    return CheckResponse(history_id=history_id, report=report)


@app.post("/probe", response_model=ServerProbeResult)
async def probe(server: ServerInput) -> ServerProbeResult:
    """SSH vào server thu thập hostname/OS/CPU/RAM/disk/manufacturer phục vụ
    button "Lấy cấu hình tự động" trên form khai báo server inventory.

    Không lưu history, không lưu credential — chạy 1 lần rồi quên.
    """
    try:
        return await probe_server(server)
    except SSHConnectError as e:
        raise HTTPException(status_code=502, detail=f"ssh_unreachable: {e}")


class DockerDetailRequest(ServerInput):
    """ServerInput + optional container name để inspect 1 container cụ thể."""
    container: str | None = None


@app.post("/docker-detail", response_model=DockerDetailResult)
async def docker_detail_endpoint(req: DockerDetailRequest) -> DockerDetailResult:
    """SSH vào server, gom toàn bộ docker system/images/networks/volumes/security +
    inspect 1 container cụ thể (kèm logs/stats/compose) nếu truyền `container`.

    Phục vụ button "View detail" trên scan result Docker.
    """
    try:
        server = ServerInput(**{k: v for k, v in req.model_dump().items() if k != "container"})
        return await docker_detail(server, container_name=req.container)
    except SSHConnectError as e:
        raise HTTPException(status_code=502, detail=f"ssh_unreachable: {e}")


@app.post("/scan-apps", response_model=AppScanResult)
async def scan_apps_endpoint(server: ServerInput) -> AppScanResult:
    """SSH vào server, liệt kê các ứng dụng đang chạy (nginx/mysql/redis/docker...).

    Phục vụ form Application CI: user chọn server → quét → list app → "Tạo mới"
    để pre-fill form. Linux scan systemctl + docker, Windows scan Get-Service.
    """
    try:
        return await scan_apps(server)
    except SSHConnectError as e:
        raise HTTPException(status_code=502, detail=f"ssh_unreachable: {e}")


@app.get("/history", response_model=list[HistorySummary])
def list_history(limit: int = 20) -> list[HistorySummary]:
    if limit < 1 or limit > HISTORY_LIMIT:
        raise HTTPException(400, f"limit phải trong [1, {HISTORY_LIMIT}]")
    with _lock:
        items = list(_history.values())
    items.sort(key=lambda e: e.checked_at, reverse=True)
    return [_summarize(e) for e in items[:limit]]


@app.get("/history/{history_id}", response_model=ServerHealthReport)
def get_history_item(history_id: str) -> ServerHealthReport:
    with _lock:
        entry = _history.get(history_id)
    if entry is None:
        raise HTTPException(404, f"Không tìm thấy history {history_id}")
    return entry.report


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = []
    context: dict | None = None  # selected_server, active_report_summary, recent_history


class ChatResponse(BaseModel):
    reply: str
    action: str | None  # "run_health_check" | "answer_from_context" | "denied" | None
    denied_reason: str | None = None
    usage: dict | None = None


@app.post("/chat", response_model=ChatResponse)
async def chat(req: ChatRequest) -> ChatResponse:
    """Read-only chat assistant.

    Enforcement:
    1. Pattern match user intent → early deny nếu match forbidden keyword
    2. LLM system prompt cấm tuyệt đối modification commands
    3. Hậu kiểm reply text — block nếu chứa shell mutation
    """
    result = await handle_chat(
        message=req.message,
        conversation_history=[m.model_dump() for m in req.history],
        context=req.context,
    )
    return ChatResponse(**result)


@app.delete("/history/{history_id}")
def delete_history_item(history_id: str) -> dict:
    with _lock:
        if _history.pop(history_id, None) is None:
            raise HTTPException(404, f"Không tìm thấy history {history_id}")
    return {"deleted": history_id}


def run() -> None:
    """`server-agent serve` entry — chạy uvicorn dev mode."""
    import uvicorn

    host = os.getenv("AGENT_HOST", "0.0.0.0")
    port = int(os.getenv("AGENT_PORT", "8001"))
    uvicorn.run("server_agent.api:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    run()
