"""Correlation models — OS↔DB và cross-node patterns."""

from __future__ import annotations

from pydantic import BaseModel, Field


class OSDBCorrelation(BaseModel):
    """Tương quan giữa vấn đề OS và triệu chứng DB."""

    severity: str  # "CRITICAL" | "WARNING" | "INFO"
    node_host: str
    os_issue: str
    db_symptom: str
    correlation_type: str  # "LIKELY_CAUSE" | "CONTRIBUTING_FACTOR" | "COINCIDENCE"
    explanation: str
    recommended_layer: str  # "OS" | "DB" | "BOTH"


class CrossNodeCorrelation(BaseModel):
    """Pattern lặp lại trên nhiều nodes trong cluster."""

    severity: str
    affected_nodes: list[str] = Field(default_factory=list)
    pattern: str  # "all_nodes_cpu_spike", "single_node_ram_issue", ...
    explanation: str
    likely_cause: str
