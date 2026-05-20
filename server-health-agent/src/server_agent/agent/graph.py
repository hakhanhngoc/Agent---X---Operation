"""LangGraph definition + ServerAgent facade (entry point cho user).

Flow:
    START → collect_metrics → analyze_thresholds → analyze_trends →
    llm_reasoning → build_report → END

Nếu collect lỗi (UNREACHABLE) → skip LLM, build report ngay với status=UNREACHABLE.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import time
from datetime import datetime, timezone

import structlog
from langgraph.graph import END, START, StateGraph

from ..analyzer.analyzer import Analyzer
from ..analyzer.thresholds import load_thresholds_from_env
from ..analyzer.trend import TrendAnalyzer
from ..collector.collector import ServerCollector
from ..models.input import ServerInput
from ..models.metrics import RawMetrics
from ..models.output import LlmUsage, Recommendation, ServerHealthReport
from .prompts import SYSTEM_PROMPT, build_user_prompt
from .state import AgentState

log = structlog.get_logger(__name__)

# Lazy import: tránh require LLM key khi chỉ chạy unit test
_LLM = None


def _get_llm():
    """Build ChatOpenAI client trỏ tới endpoint OpenAI-compatible.

    Hỗ trợ stu-platform (GPT-5-mini) hoặc bất kỳ OpenAI-compatible API nào.
    Env vars:
      - OPENAI_API_KEY:  required
      - OPENAI_BASE_URL: optional, vd https://aiportalapi.stu-platform.live/use
      - OPENAI_MODEL:    default "GPT-5-mini"
    """
    global _LLM
    if _LLM is None:
        from langchain_openai import ChatOpenAI

        kwargs = {
            "model": os.getenv("OPENAI_MODEL", "GPT-5-mini"),
            "timeout": 60,
            "max_retries": 2,
            "temperature": 0.0,
        }
        base_url = os.getenv("OPENAI_BASE_URL")
        if base_url:
            kwargs["base_url"] = base_url
        api_key = os.getenv("OPENAI_API_KEY")
        if api_key:
            kwargs["api_key"] = api_key
        _LLM = ChatOpenAI(**kwargs)
    return _LLM


# =========================================================================
# Nodes
# =========================================================================

async def node_collect_metrics(state: AgentState) -> AgentState:
    server = state["server_input"]
    log.info("collect_start", server_ip=server.ip)
    collector = ServerCollector()
    raw = await collector.collect_single(server)
    return {
        "raw_metrics": raw,
        "collection_errors": raw.collection_errors,
    }


async def node_analyze_thresholds(state: AgentState) -> AgentState:
    raw = state.get("raw_metrics")
    if raw is None or _is_unreachable(raw):
        return {"threshold_issues": []}
    issues = Analyzer(load_thresholds_from_env()).analyze(raw.metrics)
    return {"threshold_issues": issues}


async def node_analyze_trends(state: AgentState) -> AgentState:
    raw = state.get("raw_metrics")
    if raw is None or _is_unreachable(raw):
        return {"trend_analysis": None}
    history = state["server_input"].historical_metrics
    trend = TrendAnalyzer(load_thresholds_from_env()).analyze(history)
    return {"trend_analysis": trend}


async def node_llm_reasoning(state: AgentState) -> AgentState:
    raw = state.get("raw_metrics")
    if raw is None or _is_unreachable(raw):
        # Không gọi LLM khi server unreachable
        return {
            "llm_analysis": "Server không kết nối được — bỏ qua phân tích LLM",
            "recommendations": [],
            "health_score": 0,
            "overall_status": "UNREACHABLE",
            "llm_usage": LlmUsage(skipped=True, skip_reason="unreachable"),
        }

    issues = state.get("threshold_issues", [])

    # LLM_DISABLED=true → skip LLM hoàn toàn, dùng fallback deterministic.
    # Dùng khi dev local không muốn tốn token, hoặc khi API budget hết.
    if os.getenv("LLM_DISABLED", "").lower() in {"1", "true", "yes"}:
        log.info("llm_disabled_via_env")
        return {
            "llm_analysis": _fallback_summary(issues),
            "recommendations": [],
            "health_score": _fallback_score(issues),
            "overall_status": _fallback_status(issues),
            "llm_usage": LlmUsage(skipped=True, skip_reason="llm_disabled"),
        }

    metrics_dict = _trim_metrics_for_llm(raw.metrics.model_dump())
    issues_dict = [i.model_dump() for i in issues]
    trend_obj = state.get("trend_analysis")
    trend_dict = _trim_trend_for_llm(trend_obj.model_dump()) if trend_obj else None

    user_prompt = build_user_prompt(
        server_ip=raw.server_ip,
        hostname=raw.hostname,
        metrics=metrics_dict,
        issues=issues_dict,
        trend=trend_dict,
        collection_errors=raw.collection_errors[:5],  # cap 5 lỗi đầu
    )

    llm = _get_llm()
    parsed: dict | None = None
    last_error = ""
    last_resp = None
    attempts_used = 0

    for attempt in range(1, 3):
        attempts_used = attempt
        try:
            resp = await llm.ainvoke(
                [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ]
            )
            last_resp = resp
            text = resp.content if isinstance(resp.content, str) else str(resp.content)
            parsed = _extract_json(text)
            if parsed and "recommendations" in parsed:
                break
            last_error = "JSON thiếu key recommendations"
            user_prompt += (
                "\n\nLưu ý: response trước thiếu trường `recommendations`. "
                "Hãy trả về JSON đầy đủ theo schema."
            )
        except Exception as e:  # API timeout / network
            last_error = str(e)
            log.warning("llm_attempt_failed", attempt=attempt, error=last_error)
            await asyncio.sleep(2)

    if parsed is None:
        log.error("llm_failed_all_retries", error=last_error)
        return {
            "llm_analysis": f"LLM không phản hồi hợp lệ: {last_error}",
            "recommendations": [],
            "health_score": _fallback_score(issues),
            "overall_status": _fallback_status(issues),
            "llm_usage": _extract_usage(last_resp, attempts_used, skipped=True,
                                        skip_reason="all_retries_failed"),
        }

    recs = []
    for r in parsed.get("recommendations", []):
        try:
            recs.append(Recommendation(**r))
        except Exception as e:
            log.warning("invalid_recommendation", error=str(e), payload=r)

    return {
        "llm_analysis": parsed.get("llm_analysis_summary", ""),
        "recommendations": recs,
        "health_score": int(parsed.get("health_score", 50)),
        "overall_status": parsed.get("overall_status", _fallback_status(issues)),
        "llm_usage": _extract_usage(last_resp, attempts_used, skipped=False),
    }


async def node_build_report(state: AgentState) -> AgentState:
    raw = state.get("raw_metrics")
    server = state["server_input"]

    if raw is None or _is_unreachable(raw):
        report = ServerHealthReport(
            server_ip=server.ip,
            hostname=server.hostname,
            check_timestamp=datetime.now(timezone.utc),
            check_duration_seconds=raw.duration_seconds if raw else 0.0,
            overall_status="UNREACHABLE",
            health_score=0,
            llm_analysis_summary="Server không kết nối được — kiểm tra network/SSH credential",
            llm_usage=state.get("llm_usage") or LlmUsage(skipped=True, skip_reason="unreachable"),
            collection_errors=raw.collection_errors if raw else ["Lỗi khởi tạo collector"],
        )
        return {"report": report}

    report = ServerHealthReport(
        server_ip=raw.server_ip,
        hostname=raw.hostname,
        check_timestamp=datetime.now(timezone.utc),
        check_duration_seconds=raw.duration_seconds,
        overall_status=state.get("overall_status", "WARNING"),  # type: ignore[arg-type]
        health_score=state.get("health_score", 50),
        issues=state.get("threshold_issues", []),
        current_metrics=raw.metrics,
        trend_analysis=state.get("trend_analysis"),
        recommendations=state.get("recommendations", []),
        llm_analysis_summary=state.get("llm_analysis", ""),
        llm_usage=state.get("llm_usage"),
        collection_errors=raw.collection_errors,
    )
    return {"report": report}


# =========================================================================
# Helpers
# =========================================================================

def _is_unreachable(raw: RawMetrics) -> bool:
    # Nếu collection error chứa text về SSH connect failure → unreachable
    for e in raw.collection_errors:
        if "Không kết nối được" in e or "ssh" in e.lower() and "connect" in e.lower():
            return True
    # Nếu metrics rỗng hoàn toàn → unreachable
    if (
        raw.metrics.cpu.cpu_usage_percent is None
        and raw.metrics.ram.ram_total_mb is None
        and not raw.metrics.disk.partitions
    ):
        return True
    return False


_JSON_BLOCK_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL)


def _extract_json(text: str) -> dict | None:
    """Tìm JSON object trong response — chấp nhận có hoặc không có code fence."""
    m = _JSON_BLOCK_RE.search(text)
    candidate = m.group(1) if m else text
    # Lấy substring từ '{' đầu tới '}' cuối
    start = candidate.find("{")
    end = candidate.rfind("}")
    if start == -1 or end == -1 or end <= start:
        return None
    try:
        return json.loads(candidate[start : end + 1])
    except json.JSONDecodeError:
        return None


def _fallback_score(issues: list) -> int:
    critical = sum(1 for i in issues if i.severity == "CRITICAL")
    warning = sum(1 for i in issues if i.severity == "WARNING")
    if critical >= 3:
        return 25
    if critical >= 1:
        return 50
    if warning >= 3:
        return 70
    if warning >= 1:
        return 85
    return 95


def _fallback_status(issues: list) -> str:
    if any(i.severity == "CRITICAL" for i in issues):
        return "CRITICAL"
    if any(i.severity == "WARNING" for i in issues):
        return "WARNING"
    return "HEALTHY"


# Pricing ước tính (USD per 1M token). Cập nhật khi đổi model.
# GPT-5-mini xấp xỉ theo OpenAI price card; điều chỉnh qua env LLM_PRICE_INPUT_USD_PER_1M
# và LLM_PRICE_OUTPUT_USD_PER_1M nếu provider khác.
_DEFAULT_PRICE_INPUT_PER_1M = 0.25
_DEFAULT_PRICE_OUTPUT_PER_1M = 2.00


def _extract_usage(
    resp,
    attempts: int,
    skipped: bool,
    skip_reason: str | None = None,
) -> LlmUsage:
    """Build LlmUsage từ AIMessage response (langchain).

    `usage_metadata` là format chuẩn của langchain-core ≥ 0.2 — chứa
    input_tokens / output_tokens / total_tokens. Fallback `response_metadata`
    nếu provider trả về raw.
    """
    if resp is None:
        return LlmUsage(attempts=attempts, skipped=skipped, skip_reason=skip_reason)

    input_tokens = 0
    output_tokens = 0
    total_tokens = 0
    model_name: str | None = None

    um = getattr(resp, "usage_metadata", None)
    if isinstance(um, dict):
        input_tokens = int(um.get("input_tokens", 0) or 0)
        output_tokens = int(um.get("output_tokens", 0) or 0)
        total_tokens = int(um.get("total_tokens", 0) or 0)

    # Fallback: response_metadata.token_usage (OpenAI raw format)
    rm = getattr(resp, "response_metadata", None) or {}
    if not total_tokens and isinstance(rm, dict):
        tu = rm.get("token_usage") or {}
        input_tokens = int(tu.get("prompt_tokens", 0) or 0)
        output_tokens = int(tu.get("completion_tokens", 0) or 0)
        total_tokens = int(tu.get("total_tokens", 0) or 0)
    if isinstance(rm, dict):
        model_name = rm.get("model_name") or rm.get("model")

    if not total_tokens:
        total_tokens = input_tokens + output_tokens

    cost = None
    if input_tokens or output_tokens:
        in_price = float(os.getenv("LLM_PRICE_INPUT_USD_PER_1M", _DEFAULT_PRICE_INPUT_PER_1M))
        out_price = float(os.getenv("LLM_PRICE_OUTPUT_USD_PER_1M", _DEFAULT_PRICE_OUTPUT_PER_1M))
        cost = round(
            input_tokens * in_price / 1_000_000 + output_tokens * out_price / 1_000_000,
            6,
        )

    return LlmUsage(
        model=model_name,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        total_tokens=total_tokens,
        attempts=attempts,
        skipped=skipped,
        skip_reason=skip_reason,
        estimated_cost_usd=cost,
    )


def _fallback_summary(issues: list) -> str:
    """Tóm tắt nhanh không cần LLM — list issue theo severity."""
    if not issues:
        return "Không phát hiện vấn đề từ threshold check. Server có vẻ HEALTHY."
    critical = [i for i in issues if i.severity == "CRITICAL"]
    warning = [i for i in issues if i.severity == "WARNING"]
    parts: list[str] = []
    if critical:
        parts.append(f"{len(critical)} CRITICAL: " + "; ".join(i.title for i in critical[:3]))
    if warning:
        parts.append(f"{len(warning)} WARNING: " + "; ".join(i.title for i in warning[:3]))
    return ". ".join(parts) + "."


def _trim_metrics_for_llm(metrics: dict) -> dict:
    """Cắt giảm payload trước khi feed LLM — giảm 40-50% token.

    Mục tiêu giữ thông tin diagnostic, bỏ phần dư thừa:
    - top processes: 5 → 3
    - syslog errors: 10 dòng × full length → 5 dòng × 120 ký tự
    - disk.io_stats: giữ tất cả nhưng nếu >5 device thì chỉ lấy device có %util cao
    - network.interfaces: chỉ giữ interface có lỗi hoặc traffic > 0
    """
    # CPU top processes
    cpu = metrics.get("cpu", {}) or {}
    if cpu.get("top_cpu_processes"):
        cpu["top_cpu_processes"] = cpu["top_cpu_processes"][:3]
    # RAM top processes
    ram = metrics.get("ram", {}) or {}
    if ram.get("top_ram_processes"):
        ram["top_ram_processes"] = ram["top_ram_processes"][:3]
    # System syslog
    system = metrics.get("system", {}) or {}
    if system.get("last_syslog_errors"):
        system["last_syslog_errors"] = [
            (s[:120] + "…" if len(s) > 120 else s)
            for s in system["last_syslog_errors"][:5]
        ]
    # Disk IO — keep top 5 by util_percent
    disk = metrics.get("disk", {}) or {}
    io = disk.get("io_stats") or []
    if len(io) > 5:
        disk["io_stats"] = sorted(
            io,
            key=lambda r: (r.get("util_percent") or 0),
            reverse=True,
        )[:5]
    # Network interfaces — drop những interface không có traffic & không có lỗi
    net = metrics.get("network", {}) or {}
    ifaces = net.get("interfaces") or []
    keep_ifaces = []
    for i in ifaces:
        has_err = (i.get("rx_errors") or 0) > 0 or (i.get("tx_errors") or 0) > 0
        has_drop = (i.get("rx_drops") or 0) > 0 or (i.get("tx_drops") or 0) > 0
        has_traffic = (i.get("rx_mbps") or 0) > 0 or (i.get("tx_mbps") or 0) > 0
        if has_err or has_drop or has_traffic:
            keep_ifaces.append(i)
    net["interfaces"] = keep_ifaces[:5]
    return metrics


def _trim_trend_for_llm(trend: dict) -> dict:
    """Cắt trend → chỉ giữ trends có direction != FLAT hoặc có spike."""
    trends = trend.get("trends") or []
    interesting = [
        t for t in trends
        if (t.get("direction") and t["direction"] != "FLAT")
        or (t.get("spike_count") or 0) > 0
    ]
    # Nếu không có gì interesting, vẫn giữ 3 trend đầu để LLM có context
    trend["trends"] = interesting[:8] if interesting else trends[:3]
    return trend


# =========================================================================
# Graph builder
# =========================================================================

def build_graph():
    g = StateGraph(AgentState)
    g.add_node("collect_metrics", node_collect_metrics)
    g.add_node("analyze_thresholds", node_analyze_thresholds)
    g.add_node("analyze_trends", node_analyze_trends)
    g.add_node("llm_reasoning", node_llm_reasoning)
    g.add_node("build_report", node_build_report)

    g.add_edge(START, "collect_metrics")
    g.add_edge("collect_metrics", "analyze_thresholds")
    g.add_edge("analyze_thresholds", "analyze_trends")
    g.add_edge("analyze_trends", "llm_reasoning")
    g.add_edge("llm_reasoning", "build_report")
    g.add_edge("build_report", END)

    return g.compile()


# =========================================================================
# Public facade
# =========================================================================

class ServerAgent:
    """Entry point — gọi qua `agent.check(server_input)` để có report."""

    def __init__(self) -> None:
        self._graph = build_graph()

    async def check(self, server_input: ServerInput) -> ServerHealthReport:
        t0 = time.perf_counter()
        result: AgentState = await self._graph.ainvoke(
            {"server_input": server_input, "retry_count": 0}
        )
        report = result.get("report")
        if report is None:
            return ServerHealthReport(
                server_ip=server_input.ip,
                hostname=server_input.hostname,
                check_timestamp=datetime.now(timezone.utc),
                check_duration_seconds=time.perf_counter() - t0,
                overall_status="UNREACHABLE",
                health_score=0,
                llm_analysis_summary="Lỗi không xác định khi chạy graph",
            )
        return report

    async def check_multiple(self, inputs: list[ServerInput]) -> list[ServerHealthReport]:
        return await asyncio.gather(*[self.check(i) for i in inputs])
