"""FastAPI app — REST API cho BE Spring gọi qua."""

from __future__ import annotations

import time
import uuid

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .models import CheckInput, CheckResponse, HealthReport, HistoryItem, ServiceHealth
from .probes import run_check
from .store import store

app = FastAPI(title="Application Health Agent", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", response_model=ServiceHealth)
def health() -> ServiceHealth:
    return ServiceHealth(history_count=store.count())


@app.post("/check", response_model=CheckResponse)
async def check(input_: CheckInput) -> CheckResponse:
    started = time.perf_counter()
    history_id = uuid.uuid4().hex
    report = await run_check(input_, history_id, started)
    store.put(report)
    return CheckResponse(history_id=history_id, report=report)


@app.get("/history", response_model=list[HistoryItem])
def history_list(limit: int = 50) -> list[HistoryItem]:
    return store.list_summary(limit=min(max(limit, 1), 500))


@app.get("/history/{id}", response_model=HealthReport)
def history_get(id: str) -> HealthReport:
    item = store.get(id)
    if not item:
        raise HTTPException(status_code=404, detail="not_found")
    return item


@app.delete("/history/{id}", status_code=204)
def history_delete(id: str) -> None:
    if not store.delete(id):
        raise HTTPException(status_code=404, detail="not_found")
