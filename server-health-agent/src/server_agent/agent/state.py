"""LangGraph AgentState — trạng thái truyền qua các node."""

from __future__ import annotations

from typing import TypedDict

from ..models.input import ServerInput
from ..models.metrics import RawMetrics
from ..models.output import Issue, LlmUsage, Recommendation, ServerHealthReport, TrendAnalysis


class AgentState(TypedDict, total=False):
    # Input
    server_input: ServerInput

    # Collected data
    raw_metrics: RawMetrics | None
    collection_errors: list[str]

    # Analysis
    threshold_issues: list[Issue]
    trend_analysis: TrendAnalysis | None

    # LLM output
    llm_analysis: str
    recommendations: list[Recommendation]
    health_score: int
    overall_status: str
    llm_usage: LlmUsage | None

    # Final
    report: ServerHealthReport | None

    # Control flow
    retry_count: int
    error: str | None
