"""LangGraph: cluster-aware database health check.

Flow:
  START
    → detect_topology       (resolve UNKNOWN từ topology_raw)
    → collect_all_parallel  (DB + Server OS song song mọi nodes)
    → analyze_per_node      (threshold + os_db_correlation per node)
    → analyze_topology      (RAC / DG / streaming / galera / mysql_repl)
    → analyze_cluster       (aggregate + cluster_issues + score)
    → llm_reasoning         (topology-aware prompt, optional)
    → build_report          (DatabaseClusterHealthReport)
  END
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import time
from datetime import datetime, timezone
from typing import Any

import structlog
from langgraph.graph import END, START, StateGraph

from ..analyzer.cluster_analyzer import aggregate_cluster
from ..analyzer.correlation import detect_cross_node_patterns, detect_os_db_correlations
from ..analyzer.node_analyzer import (
    analyze_node,
    node_score_from_issues,
    node_status_from_issues,
)
from ..analyzer.thresholds import load_thresholds_from_env
from ..collectors import get_collector
from ..connectors import get_connector
from ..connectors.base import DBConnectError
from ..models.input import DatabaseClusterInput, DatabaseNodeInput, DBType, TopologyType
from ..models.metrics import DBCurrentMetrics
from ..models.output import (
    ClusterStatus,
    DatabaseClusterHealthReport,
    LlmUsage,
    NodeHealthReport,
    Recommendation,
)
from ..models.topology_models import (
    ReplicationHealth,
    TopologyAnalysis,
)
from ..server_adapter import ServerAgentClient
from ..topology.detector import detect_node_role, detect_topology
from ..topology.galera import analyze_galera
from ..topology.mysql_replication import analyze_mysql_replication
from ..topology.pg_replication import analyze_pg_replication
from .prompts import build_system_prompt, build_user_prompt
from .state import DBClusterAgentState

log = structlog.get_logger(__name__)

_LLM: Any = None


def _get_llm():
    global _LLM
    if _LLM is None:
        from langchain_openai import ChatOpenAI

        kwargs: dict[str, Any] = {
            "model": os.getenv("OPENAI_MODEL", "GPT-5.4-mini"),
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

async def node_collect_all(state: DBClusterAgentState) -> DBClusterAgentState:
    """Collect DB metrics + Server OS reports song song trên mọi nodes."""
    ci = state["cluster_input"]
    timeout_conn = int(os.getenv("DB_CONNECT_TIMEOUT", "10"))
    timeout_q = int(os.getenv("DB_QUERY_TIMEOUT", "30"))
    sem = asyncio.Semaphore(int(os.getenv("MAX_CONCURRENT_DB_CONNECTIONS", "20")))
    collector = get_collector(ci.db_type)
    server_client = ServerAgentClient()

    async def collect_one(node: DatabaseNodeInput) -> tuple[str, DBCurrentMetrics, dict | None, list[str]]:
        errs: list[str] = []
        # DB metrics
        creds = node.db_credentials_override or ci.db_credentials
        async with sem:
            try:
                async with get_connector(
                    ci.db_type, node, creds,
                    connect_timeout=timeout_conn,
                    query_timeout=timeout_q,
                ) as conn:
                    metrics = await collector.collect(conn, node)
            except DBConnectError as e:
                errs.append(str(e))
                metrics = DBCurrentMetrics(node_host=node.host, collection_errors=[str(e)])
            except Exception as e:
                errs.append(f"Collector error: {e}")
                metrics = DBCurrentMetrics(node_host=node.host, collection_errors=[str(e)])

        # Server report
        server_report: dict | None = ci.prefetched_server_reports.get(node.host) or None
        if server_report is None and (node.ssh_credentials_override or ci.ssh_credentials):
            ssh = node.ssh_credentials_override or ci.ssh_credentials
            try:
                server_report = await server_client.check_server(
                    ip=node.host,
                    username=ssh.username,
                    password=ssh.password,
                    ssh_key_path=ssh.ssh_key_path,
                    ssh_port=ssh.ssh_port,
                    hostname=node.node_name,
                )
            except Exception as e:
                errs.append(f"Server agent call failed: {e}")

        return node.host, metrics, server_report, errs

    results = await asyncio.gather(
        *(collect_one(n) for n in ci.nodes), return_exceptions=False
    )

    node_db_metrics: dict[str, DBCurrentMetrics] = {}
    node_server_reports: dict[str, dict | None] = {}
    node_collection_errors: dict[str, list[str]] = {}

    for host, metrics, server_report, errs in results:
        node_db_metrics[host] = metrics
        node_server_reports[host] = server_report
        node_collection_errors[host] = errs + metrics.collection_errors

    return {
        "node_db_metrics": node_db_metrics,
        "node_server_reports": node_server_reports,
        "node_collection_errors": node_collection_errors,
    }


async def node_detect_topology(state: DBClusterAgentState) -> DBClusterAgentState:
    ci = state["cluster_input"]
    metrics = state.get("node_db_metrics", {})
    detected = detect_topology(ci.db_type, ci.topology, metrics)
    roles = {h: detect_node_role(ci.db_type, m, ci.nodes[0].role) for h, m in metrics.items()}
    return {"detected_topology": detected.value, "detected_roles": roles}


async def node_analyze_per_node(state: DBClusterAgentState) -> DBClusterAgentState:
    metrics = state.get("node_db_metrics", {})
    server_reports = state.get("node_server_reports", {})
    t = load_thresholds_from_env()

    node_issues = {h: analyze_node(m, t) for h, m in metrics.items()}
    node_correlations = {
        h: detect_os_db_correlations(h, metrics[h], server_reports.get(h))
        for h in metrics
    }
    scores = {h: node_score_from_issues(node_issues[h]) for h in metrics}
    statuses = {h: node_status_from_issues(node_issues[h]) for h in metrics}

    # UNREACHABLE override
    for h in metrics:
        m = metrics[h]
        unreachable = bool(m.collection_errors) and (
            m.sessions.total_sessions is None and m.db_version is None
        )
        if unreachable:
            statuses[h] = "UNREACHABLE"
            scores[h] = 0

    return {
        "node_issues": node_issues,
        "node_os_correlations": node_correlations,
        "node_health_scores": scores,
        "node_statuses": statuses,
    }


async def node_analyze_topology(state: DBClusterAgentState) -> DBClusterAgentState:
    ci = state["cluster_input"]
    metrics = state.get("node_db_metrics", {})
    detected = TopologyType(state.get("detected_topology", TopologyType.UNKNOWN.value))
    t = load_thresholds_from_env()

    topology_analysis = TopologyAnalysis(topology_type=detected.value)
    replication_health = ReplicationHealth(overall_status="NOT_APPLICABLE")

    # PG
    if ci.db_type == DBType.POSTGRESQL and detected in (
        TopologyType.PG_STREAMING, TopologyType.PG_PATRONI
    ):
        pg, broken, lagging = analyze_pg_replication(
            metrics,
            lag_warning_sec=t.repl_lag_warning_sec,
            lag_critical_sec=t.repl_lag_critical_sec,
            inactive_slot_warning_gb=t.pg_slot_wal_warning_gb,
        )
        topology_analysis.pg_replication = pg
        topology_analysis.replication_healthy = not broken and not lagging
        if broken:
            topology_analysis.replication_issues = [
                f"{p.source_host}→{p.target_host}: BROKEN" for p in broken
            ]
        max_lag = max(
            (p.lag_seconds or 0 for p in broken + lagging), default=None
        )
        replication_health = ReplicationHealth(
            overall_status="BROKEN" if broken else ("LAG" if lagging else "OK"),
            max_lag_seconds=max_lag,
            broken_pairs=broken,
            lagging_pairs=lagging,
        )

    # MySQL / MariaDB replication
    elif ci.db_type in (DBType.MYSQL, DBType.MARIADB) and detected in (
        TopologyType.MYSQL_MASTER_SLAVE,
        TopologyType.MYSQL_MASTER_MASTER,
        TopologyType.MYSQL_GROUP_REPL,
        TopologyType.MYSQL_INNODB_CLUSTER,
        TopologyType.MARIADB_MASTER_SLAVE,
    ):
        my, broken, lagging = analyze_mysql_replication(
            metrics,
            lag_warning_sec=t.repl_lag_warning_sec,
            lag_critical_sec=t.repl_lag_critical_sec,
        )
        topology_analysis.mysql_replication = my
        topology_analysis.replication_healthy = not broken and not lagging
        max_lag = max(
            (p.lag_seconds or 0 for p in broken + lagging), default=None
        )
        replication_health = ReplicationHealth(
            overall_status="BROKEN" if broken else ("LAG" if lagging else "OK"),
            max_lag_seconds=max_lag,
            broken_pairs=broken,
            lagging_pairs=lagging,
        )

    # Galera
    elif ci.db_type == DBType.MARIADB and detected in (
        TopologyType.MARIADB_GALERA, TopologyType.MARIADB_MAXSCALE_GALERA
    ):
        g, issues = analyze_galera(
            metrics,
            expected_size=ci.expected_node_count,
            fc_warning=t.galera_fc_warning,
            fc_critical=t.galera_fc_critical,
        )
        topology_analysis.galera = g
        topology_analysis.replication_healthy = not g.split_brain_detected and g.quorum_ok
        topology_analysis.replication_issues = issues
        replication_health = ReplicationHealth(
            overall_status="BROKEN" if g.split_brain_detected else "OK",
        )

    return {
        "topology_analysis": topology_analysis,
        "replication_health": replication_health,
    }


async def node_analyze_cluster(state: DBClusterAgentState) -> DBClusterAgentState:
    ci = state["cluster_input"]
    metrics = state.get("node_db_metrics", {})
    server_reports = state.get("node_server_reports", {})
    scores = state.get("node_health_scores", {})
    statuses = state.get("node_statuses", {})
    issues = state.get("node_issues", {})
    correlations = state.get("node_os_correlations", {})
    detected_roles = state.get("detected_roles", {})

    node_reports: list[NodeHealthReport] = []
    for n in ci.nodes:
        h = n.host
        node_reports.append(NodeHealthReport(
            node_host=h,
            node_name=n.node_name,
            role=n.role.value if hasattr(n.role, "value") else str(n.role),
            detected_role=detected_roles.get(h),
            role_mismatch=(
                detected_roles.get(h) not in (None, n.role.value if hasattr(n.role, "value") else str(n.role))
                and (n.role.value if hasattr(n.role, "value") else "") not in ("unknown",)
            ),
            node_status=statuses.get(h, "WARNING"),  # type: ignore[arg-type]
            node_health_score=scores.get(h, 50),
            db_version=metrics.get(h).db_version if metrics.get(h) else None,
            db_metrics=metrics.get(h),
            server_report=server_reports.get(h),
            issues=issues.get(h, []),
            os_db_correlations=correlations.get(h, []),
            collection_errors=state.get("node_collection_errors", {}).get(h, []),
        ))

    cluster_status, cluster_score, cluster_issues = aggregate_cluster(
        node_reports=node_reports,
        topology=TopologyType(state.get("detected_topology", TopologyType.UNKNOWN.value)),
        topology_analysis=state.get("topology_analysis"),
        replication_health=state.get("replication_health"),
        expected_node_count=ci.expected_node_count,
    )

    cross_node = detect_cross_node_patterns(server_reports)

    return {
        "cluster_status": cluster_status,
        "cluster_health_score": cluster_score,
        "cluster_issues": cluster_issues,
        "cross_node_correlations": cross_node,
    }


async def node_llm_reasoning(state: DBClusterAgentState) -> DBClusterAgentState:
    ci = state["cluster_input"]
    cluster_status = state.get("cluster_status")
    score = state.get("cluster_health_score", 50)
    detected = TopologyType(state.get("detected_topology", TopologyType.UNKNOWN.value))

    # Skip LLM
    if os.getenv("LLM_DISABLED", "").lower() in {"1", "true", "yes"}:
        return {
            "llm_analysis": _fallback_summary(state),
            "recommendations": [],
            "llm_usage": LlmUsage(skipped=True, skip_reason="llm_disabled"),
        }

    # All unreachable
    statuses = state.get("node_statuses", {})
    if statuses and all(s == "UNREACHABLE" for s in statuses.values()):
        return {
            "llm_analysis": "Tất cả nodes UNREACHABLE — bỏ qua LLM",
            "recommendations": [],
            "llm_usage": LlmUsage(skipped=True, skip_reason="all_unreachable"),
        }

    # Build compact payload
    node_payloads = _build_node_payloads(state)
    topology_dict = (
        state.get("topology_analysis").model_dump() if state.get("topology_analysis") else None
    )
    repl_dict = (
        state.get("replication_health").model_dump() if state.get("replication_health") else None
    )

    system_prompt = build_system_prompt(detected)
    user_prompt = build_user_prompt(
        cluster_name=ci.cluster_name,
        db_type=ci.db_type.value,
        topology=detected.value,
        environment=ci.environment,
        expected_node_count=ci.expected_node_count,
        node_payloads=node_payloads,
        cluster_issues=[i.model_dump() for i in state.get("cluster_issues", [])],
        topology_analysis=topology_dict,
        replication_health=repl_dict,
        cross_node_correlations=[c.model_dump() for c in state.get("cross_node_correlations", [])],
        os_db_correlations=_flatten_os_db_correlations(state),
    )

    llm = _get_llm()
    parsed: dict | None = None
    last_resp = None
    last_err = ""
    attempts = 0

    for attempt in range(1, 3):
        attempts = attempt
        try:
            resp = await llm.ainvoke([
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ])
            last_resp = resp
            text = resp.content if isinstance(resp.content, str) else str(resp.content)
            parsed = _extract_json(text)
            if parsed and "recommendations" in parsed:
                break
            last_err = "JSON thiếu key recommendations"
        except Exception as e:
            last_err = str(e)
            log.warning("llm_attempt_failed", attempt=attempt, error=last_err)
            await asyncio.sleep(2)

    if parsed is None:
        return {
            "llm_analysis": f"LLM không phản hồi hợp lệ: {last_err}",
            "recommendations": [],
            "llm_usage": _extract_usage(last_resp, attempts, skipped=True,
                                        skip_reason="all_retries_failed"),
        }

    recs: list[Recommendation] = []
    for r in parsed.get("recommendations", []):
        try:
            recs.append(Recommendation(**r))
        except Exception as e:
            log.warning("invalid_recommendation", error=str(e), payload=r)

    # LLM có thể override status / score
    if "cluster_health_score" in parsed:
        try:
            new_score = int(parsed["cluster_health_score"])
            # Tin LLM nếu lệch không quá 25 điểm
            if abs(new_score - score) <= 25:
                score = new_score
        except (TypeError, ValueError):
            pass

    return {
        "llm_analysis": parsed.get("summary_vi") or parsed.get("root_cause_summary") or "",
        "recommendations": recs,
        "cluster_health_score": score,
        "llm_usage": _extract_usage(last_resp, attempts, skipped=False),
    }


async def node_build_report(state: DBClusterAgentState) -> DBClusterAgentState:
    ci = state["cluster_input"]
    metrics = state.get("node_db_metrics", {})
    server_reports = state.get("node_server_reports", {})
    scores = state.get("node_health_scores", {})
    statuses = state.get("node_statuses", {})
    issues = state.get("node_issues", {})
    correlations = state.get("node_os_correlations", {})
    detected_roles = state.get("detected_roles", {})

    node_reports: list[NodeHealthReport] = []
    flat_os_db: list = []
    for n in ci.nodes:
        h = n.host
        nh = NodeHealthReport(
            node_host=h,
            node_name=n.node_name,
            role=n.role.value if hasattr(n.role, "value") else str(n.role),
            detected_role=detected_roles.get(h),
            role_mismatch=False,
            node_status=statuses.get(h, "WARNING"),  # type: ignore[arg-type]
            node_health_score=scores.get(h, 50),
            db_version=metrics.get(h).db_version if metrics.get(h) else None,
            db_metrics=metrics.get(h),
            server_report=server_reports.get(h),
            issues=issues.get(h, []),
            os_db_correlations=correlations.get(h, []),
            collection_errors=state.get("node_collection_errors", {}).get(h, []),
        )
        node_reports.append(nh)
        flat_os_db.extend(correlations.get(h, []))

    cluster_status = state.get("cluster_status") or ClusterStatus(
        status="CRITICAL", available_nodes=0, total_nodes=len(ci.nodes),
    )

    report = DatabaseClusterHealthReport(
        cluster_name=ci.cluster_name,
        db_type=ci.db_type.value,
        topology=state.get("detected_topology", ci.topology.value),
        environment=ci.environment,
        check_timestamp=datetime.now(timezone.utc),
        check_duration_seconds=state.get("duration_seconds", 0.0),
        cluster_status=cluster_status,
        cluster_health_score=state.get("cluster_health_score", 50),
        cluster_issues=state.get("cluster_issues", []),
        node_reports=node_reports,
        topology_analysis=state.get("topology_analysis"),
        replication_health=state.get("replication_health"),
        cross_node_correlations=state.get("cross_node_correlations", []),
        os_db_correlations=flat_os_db,
        recommendations=state.get("recommendations", []),
        llm_analysis_summary=state.get("llm_analysis", ""),
        llm_usage=state.get("llm_usage"),
        collection_errors=state.get("node_collection_errors", {}),
    )
    return {"report": report}


# =========================================================================
# Helpers
# =========================================================================

_JSON_BLOCK_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL)


def _extract_json(text: str) -> dict | None:
    m = _JSON_BLOCK_RE.search(text)
    candidate = m.group(1) if m else text
    start = candidate.find("{")
    end = candidate.rfind("}")
    if start == -1 or end == -1 or end <= start:
        return None
    try:
        return json.loads(candidate[start: end + 1])
    except json.JSONDecodeError:
        return None


_DEFAULT_PRICE_INPUT_PER_1M = 0.25
_DEFAULT_PRICE_OUTPUT_PER_1M = 2.00


def _extract_usage(resp, attempts: int, skipped: bool, skip_reason: str | None = None) -> LlmUsage:
    if resp is None:
        return LlmUsage(attempts=attempts, skipped=skipped, skip_reason=skip_reason)

    input_tokens = output_tokens = total_tokens = 0
    model_name: str | None = None

    um = getattr(resp, "usage_metadata", None)
    if isinstance(um, dict):
        input_tokens = int(um.get("input_tokens", 0) or 0)
        output_tokens = int(um.get("output_tokens", 0) or 0)
        total_tokens = int(um.get("total_tokens", 0) or 0)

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
            input_tokens * in_price / 1_000_000 + output_tokens * out_price / 1_000_000, 6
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


def _build_node_payloads(state: DBClusterAgentState) -> list[dict]:
    """Trim payload mỗi node trước khi feed LLM."""
    payloads = []
    metrics = state.get("node_db_metrics", {})
    issues = state.get("node_issues", {})
    statuses = state.get("node_statuses", {})
    scores = state.get("node_health_scores", {})
    server_reports = state.get("node_server_reports", {})
    detected_roles = state.get("detected_roles", {})

    for host, m in metrics.items():
        payloads.append({
            "host": host,
            "status": statuses.get(host),
            "score": scores.get(host),
            "detected_role": detected_roles.get(host),
            "db_version": m.db_version,
            "sessions": m.sessions.model_dump(),
            "cache": m.cache.model_dump(),
            "locks": m.locks.model_dump(),
            "replication": m.replication.model_dump(),
            "issues": [i.model_dump() for i in issues.get(host, [])][:10],
            "os_summary": _summarize_server(server_reports.get(host)),
            "collection_errors": (m.collection_errors or [])[:3],
        })
    return payloads


def _summarize_server(server_report: dict | None) -> dict | None:
    if not server_report:
        return None
    cur = server_report.get("current_metrics") or {}
    cpu = cur.get("cpu") or {}
    ram = cur.get("ram") or {}
    return {
        "status": server_report.get("overall_status"),
        "score": server_report.get("health_score"),
        "cpu_pct": cpu.get("cpu_usage_percent"),
        "iowait_pct": cpu.get("cpu_iowait_percent"),
        "ram_pct": ram.get("ram_used_percent"),
        "swap_pct": ram.get("swap_used_percent"),
    }


def _flatten_os_db_correlations(state: DBClusterAgentState) -> list[dict]:
    out: list[dict] = []
    for host, corrs in state.get("node_os_correlations", {}).items():
        for c in corrs:
            out.append(c.model_dump())
    return out


def _fallback_summary(state: DBClusterAgentState) -> str:
    cluster_issues = state.get("cluster_issues", [])
    critical = sum(1 for i in cluster_issues if i.severity == "CRITICAL")
    warning = sum(1 for i in cluster_issues if i.severity == "WARNING")
    if not cluster_issues:
        return "Cluster có vẻ HEALTHY (đánh giá deterministic, không qua LLM)."
    parts = []
    if critical:
        parts.append(f"{critical} CRITICAL: " + "; ".join(i.title for i in cluster_issues if i.severity == "CRITICAL")[:3])
    if warning:
        parts.append(f"{warning} WARNING: " + "; ".join(i.title for i in cluster_issues if i.severity == "WARNING")[:3])
    return ". ".join(parts) + "."


# =========================================================================
# Graph builder
# =========================================================================

def build_graph():
    g = StateGraph(DBClusterAgentState)
    g.add_node("collect_all", node_collect_all)
    g.add_node("detect_topology", node_detect_topology)
    g.add_node("analyze_per_node", node_analyze_per_node)
    g.add_node("analyze_topology", node_analyze_topology)
    g.add_node("analyze_cluster", node_analyze_cluster)
    g.add_node("llm_reasoning", node_llm_reasoning)
    g.add_node("build_report", node_build_report)

    g.add_edge(START, "collect_all")
    g.add_edge("collect_all", "detect_topology")
    g.add_edge("detect_topology", "analyze_per_node")
    g.add_edge("analyze_per_node", "analyze_topology")
    g.add_edge("analyze_topology", "analyze_cluster")
    g.add_edge("analyze_cluster", "llm_reasoning")
    g.add_edge("llm_reasoning", "build_report")
    g.add_edge("build_report", END)
    return g.compile()


# =========================================================================
# Facade
# =========================================================================

class DatabaseClusterAgent:
    def __init__(self) -> None:
        self._graph = build_graph()

    async def check(self, ci: DatabaseClusterInput) -> DatabaseClusterHealthReport:
        t0 = time.perf_counter()
        result: DBClusterAgentState = await self._graph.ainvoke(
            {"cluster_input": ci}
        )
        duration = time.perf_counter() - t0
        report = result.get("report")
        if report is None:
            return DatabaseClusterHealthReport(
                cluster_name=ci.cluster_name,
                db_type=ci.db_type.value,
                topology=ci.topology.value,
                environment=ci.environment,
                check_timestamp=datetime.now(timezone.utc),
                check_duration_seconds=duration,
                cluster_status=ClusterStatus(
                    status="CRITICAL", available_nodes=0, total_nodes=len(ci.nodes),
                ),
                cluster_health_score=0,
            )
        report.check_duration_seconds = duration
        return report
