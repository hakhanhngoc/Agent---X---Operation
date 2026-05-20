from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from .metrics import CurrentMetrics


class Issue(BaseModel):
    severity: Literal["CRITICAL", "WARNING", "INFO"]
    category: str  # "CPU", "RAM", "DISK", "NETWORK", "PROCESS", "SYSTEM"
    title: str
    detail: str
    metric_value: str
    threshold: str
    evidence: list[str] = []


class Recommendation(BaseModel):
    priority: int
    action: str
    reason: str
    risk_if_done: str
    risk_if_not_done: str
    rollback_plan: str
    requires_approval_level: Literal["L1", "L2", "L3"]
    commands: list[str] = []


class MetricTrend(BaseModel):
    metric_name: str
    direction: Literal["UP", "DOWN", "FLAT", "SPIKE"]
    slope_per_day: float | None = None
    spike_count: int = 0
    summary: str  # human-readable, ví dụ "Tăng đều từ 71% → 94% — dấu hiệu memory leak"
    days_until_critical: int | None = None  # projection nếu trend tiếp tục


class TrendAnalysis(BaseModel):
    trends: list[MetricTrend] = []
    anomalies: list[str] = []


class LlmUsage(BaseModel):
    """Token usage cho 1 lần gọi LLM (1 health check)."""

    model: str | None = None        # tên model thực sử dụng (echo từ response)
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    attempts: int = 0               # số lần retry (1 = thành công ngay)
    skipped: bool = False           # True nếu LLM_DISABLED hoặc server UNREACHABLE
    skip_reason: str | None = None  # "llm_disabled" | "unreachable" | "all_retries_failed"
    estimated_cost_usd: float | None = None  # ước tính theo pricing GPT-5-mini


class ServerHealthReport(BaseModel):
    # Metadata
    server_ip: str
    hostname: str | None = None
    check_timestamp: datetime
    check_duration_seconds: float

    # Kết quả tổng thể
    overall_status: Literal["HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"]
    health_score: int  # 0-100

    # Chi tiết
    issues: list[Issue] = []
    current_metrics: CurrentMetrics = CurrentMetrics()
    trend_analysis: TrendAnalysis | None = None
    recommendations: list[Recommendation] = []

    # LLM
    llm_analysis_summary: str = ""
    llm_usage: LlmUsage | None = None

    # Errors
    collection_errors: list[str] = []
