"""Probe Redis — INFO + REPLICATION + CLUSTER + SLOWLOG + CLIENT LIST.

Hỗ trợ 3 deployment:
  - STANDALONE: 1 node
  - REPLICATION: master + replicas (qua INFO replication)
  - CLUSTER: scrape CLUSTER NODES → probe từng node song song

Yêu cầu lib: redis>=5 (redis.asyncio).
"""

from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone

from .models import (
    CheckInput,
    ClientInfo,
    HealthReport,
    Issue,
    NodeReport,
    NodeSection,
    OverallStatus,
    SlowLogEntry,
)


async def run_check(input_: CheckInput, history_id: str, started: float) -> HealthReport:
    issues: list[Issue] = []
    nodes: list[NodeReport] = []

    # Step 1: connect entry node
    entry = await _probe_node(
        host=input_.host,
        port=input_.port,
        password=input_.password,
        username=input_.username,
        db=input_.db,
        use_tls=input_.use_tls,
        timeout=input_.timeout_seconds,
        slowlog_top=input_.slowlog_top,
        client_list_top=input_.client_list_top,
    )
    nodes.append(entry)

    if not entry.reachable:
        issues.append(
            Issue(
                severity="CRITICAL",
                category="REDIS",
                title="Entry node unreachable",
                message=entry.error or "connection failed",
            )
        )
        duration_ms = int((time.perf_counter() - started) * 1000)
        return HealthReport(
            id=history_id,
            ci_id=input_.ci_id,
            ci_code=input_.ci_code,
            ci_name=input_.ci_name,
            checked_at=datetime.now(timezone.utc),
            duration_ms=duration_ms,
            overall_status="UNREACHABLE",
            health_score=0,
            cluster_mode=input_.cluster_mode,
            deployment="UNKNOWN",
            nodes=nodes,
            issues=issues,
            summary={"reachable_nodes": 0, "total_nodes": 1},
        )

    deployment = _detect_deployment(entry)

    # Step 2: discover additional nodes if cluster or replication
    if input_.cluster_mode or deployment == "CLUSTER":
        cluster_nodes = _extract_cluster_nodes(entry)
        # Loại trùng với entry
        peers = [
            (h, p) for (h, p) in cluster_nodes
            if not (h == input_.host and p == input_.port)
        ]
        if peers:
            extra = await asyncio.gather(
                *[
                    _probe_node(
                        host=h, port=p,
                        password=input_.password, username=input_.username,
                        db=0, use_tls=input_.use_tls,
                        timeout=input_.timeout_seconds,
                        slowlog_top=0, client_list_top=0,  # giảm tải peer
                    )
                    for (h, p) in peers
                ],
                return_exceptions=True,
            )
            for n in extra:
                if isinstance(n, NodeReport):
                    nodes.append(n)
                elif isinstance(n, Exception):
                    issues.append(
                        Issue(
                            severity="WARNING",
                            category="REDIS",
                            title="Cluster peer probe failed",
                            message=f"{type(n).__name__}: {n}",
                        )
                    )
    elif deployment == "REPLICATION":
        # Lấy replica list từ INFO replication
        for h, p in _extract_replicas(entry):
            if h == input_.host and p == input_.port:
                continue
            try:
                rep_node = await _probe_node(
                    host=h, port=p,
                    password=input_.password, username=input_.username,
                    db=0, use_tls=input_.use_tls,
                    timeout=input_.timeout_seconds,
                    slowlog_top=0, client_list_top=0,
                )
                nodes.append(rep_node)
            except Exception as e:  # noqa: BLE001
                issues.append(
                    Issue(
                        severity="WARNING",
                        category="REDIS",
                        title="Replica probe failed",
                        message=f"{h}:{p}: {type(e).__name__}: {e}",
                    )
                )

    # Step 3: grade
    issues.extend(_derive_issues(entry, nodes, input_))
    score = _score(nodes, issues)
    status = _grade(score, issues, nodes)

    reachable = sum(1 for n in nodes if n.reachable)
    summary = {
        "reachable_nodes": reachable,
        "total_nodes": len(nodes),
        "deployment": deployment,
    }
    # Quick stats từ entry
    mem_sec = _section(entry, "memory")
    cli_sec = _section(entry, "clients")
    stats_sec = _section(entry, "stats")
    if mem_sec:
        summary["used_memory_human"] = mem_sec.details.get("used_memory_human")
        summary["used_memory_peak_human"] = mem_sec.details.get("used_memory_peak_human")
    if cli_sec:
        summary["connected_clients"] = cli_sec.details.get("connected_clients")
    if stats_sec:
        summary["total_commands_processed"] = stats_sec.details.get(
            "total_commands_processed"
        )
        summary["instantaneous_ops_per_sec"] = stats_sec.details.get(
            "instantaneous_ops_per_sec"
        )
        summary["keyspace_hits"] = stats_sec.details.get("keyspace_hits")
        summary["keyspace_misses"] = stats_sec.details.get("keyspace_misses")

    duration_ms = int((time.perf_counter() - started) * 1000)
    return HealthReport(
        id=history_id,
        ci_id=input_.ci_id,
        ci_code=input_.ci_code,
        ci_name=input_.ci_name,
        checked_at=datetime.now(timezone.utc),
        duration_ms=duration_ms,
        overall_status=status,
        health_score=score,
        cluster_mode=input_.cluster_mode or deployment == "CLUSTER",
        deployment=deployment,
        nodes=nodes,
        issues=issues,
        summary=summary,
    )


# ---------- Per-node probe ----------

async def _probe_node(
    *,
    host: str,
    port: int,
    password: str | None,
    username: str | None,
    db: int,
    use_tls: bool,
    timeout: int,
    slowlog_top: int,
    client_list_top: int,
) -> NodeReport:
    import redis.asyncio as redis_async  # type: ignore

    node = NodeReport(host=host, port=port, reachable=False)

    try:
        client = redis_async.Redis(
            host=host,
            port=port,
            password=password,
            username=username,
            db=db,
            ssl=use_tls,
            socket_timeout=timeout,
            socket_connect_timeout=timeout,
            decode_responses=True,
        )
    except Exception as e:  # noqa: BLE001
        node.error = f"{type(e).__name__}: {e}"
        return node

    try:
        # PING first (cheap reachability check)
        pong = await asyncio.wait_for(client.ping(), timeout=timeout)
        if not pong:
            node.error = "PING did not return PONG"
            return node

        node.reachable = True

        # INFO all
        info_raw = await asyncio.wait_for(client.info(), timeout=timeout)
        if isinstance(info_raw, dict):
            node.sections = _info_to_sections(info_raw)
            repl = info_raw.get("role")
            if repl:
                node.role = str(repl)

        # SLOWLOG GET <top>
        if slowlog_top > 0:
            try:
                rows = await asyncio.wait_for(client.slowlog_get(slowlog_top), timeout=timeout)
                node.slowlog = [
                    SlowLogEntry(
                        id=int(r.get("id", 0)),
                        timestamp=int(r.get("start_time", 0)),
                        duration_us=int(r.get("duration", 0)),
                        command=_fmt_slowlog_cmd(r.get("command")),
                        client=(r.get("client_address") or r.get("client_name") or None),
                    )
                    for r in (rows or [])
                ]
            except Exception:  # noqa: BLE001
                pass

        # CLIENT LIST
        if client_list_top > 0:
            try:
                cl = await asyncio.wait_for(
                    client.client_list(), timeout=timeout
                )
                # Sort by idle desc nếu có; lấy top
                cl_sorted = sorted(
                    cl or [],
                    key=lambda c: -int(c.get("age", 0) or 0),
                )[:client_list_top]
                node.clients = [
                    ClientInfo(
                        id=_to_int(c.get("id")),
                        addr=c.get("addr"),
                        name=c.get("name"),
                        age_seconds=_to_int(c.get("age")),
                        idle_seconds=_to_int(c.get("idle")),
                        db=_to_int(c.get("db")),
                        cmd=c.get("cmd"),
                        flags=c.get("flags"),
                    )
                    for c in cl_sorted
                ]
            except Exception:  # noqa: BLE001
                pass
    except asyncio.TimeoutError:
        node.error = f"timeout after {timeout}s"
        node.reachable = False
    except Exception as e:  # noqa: BLE001
        node.error = f"{type(e).__name__}: {e}"
        node.reachable = False
    finally:
        try:
            await client.aclose()
        except Exception:  # noqa: BLE001
            pass

    return node


# ---------- Helpers ----------

INFO_SECTION_MAP = [
    ("server", "Server"),
    ("clients", "Clients"),
    ("memory", "Memory"),
    ("persistence", "Persistence"),
    ("stats", "Stats"),
    ("replication", "Replication"),
    ("cpu", "CPU"),
    ("commandstats", "Commands"),
    ("keyspace", "Keyspace"),
    ("cluster", "Cluster"),
]

SECTION_KEY_PREFIXES = {
    "server": ("redis_version", "redis_mode", "os", "arch_bits", "process_id",
               "tcp_port", "uptime_in_seconds", "uptime_in_days", "config_file"),
    "clients": ("connected_clients", "cluster_connections", "maxclients",
                "blocked_clients", "tracking_clients", "total_watched_keys"),
    "memory": ("used_memory", "used_memory_human", "used_memory_peak",
               "used_memory_peak_human", "maxmemory", "maxmemory_human",
               "maxmemory_policy", "mem_fragmentation_ratio", "rss_overhead_ratio"),
    "persistence": ("loading", "rdb_changes_since_last_save",
                    "rdb_last_save_time", "rdb_last_bgsave_status",
                    "aof_enabled", "aof_last_rewrite_time_sec",
                    "aof_last_bgrewrite_status"),
    "stats": ("total_connections_received", "total_commands_processed",
              "instantaneous_ops_per_sec", "rejected_connections",
              "expired_keys", "evicted_keys", "keyspace_hits", "keyspace_misses",
              "total_net_input_bytes", "total_net_output_bytes"),
    "replication": ("role", "connected_slaves", "master_host", "master_port",
                    "master_link_status", "master_last_io_seconds_ago",
                    "master_sync_in_progress", "slave_repl_offset"),
    "cpu": ("used_cpu_sys", "used_cpu_user"),
    "cluster": ("cluster_enabled",),
}


def _info_to_sections(info: dict) -> list[NodeSection]:
    sections: list[NodeSection] = []
    for key, label in INFO_SECTION_MAP:
        prefixes = SECTION_KEY_PREFIXES.get(key)
        details: dict = {}
        if key == "keyspace":
            # redis-py group keyspace as nested dict per db
            for k, v in info.items():
                if k.startswith("db"):
                    details[k] = v
        elif key == "commandstats":
            # Cmdstat_* keys
            for k, v in info.items():
                if k.startswith("cmdstat_"):
                    details[k] = v
        elif key == "replication":
            for k, v in info.items():
                if k == "role" or k.startswith(("master_", "slave", "connected_slaves", "repl_")):
                    details[k] = v
        else:
            for k, v in info.items():
                if prefixes and k in prefixes:
                    details[k] = v

        if not details:
            continue

        summary = _summarize_section(key, details)
        ok = _section_ok(key, details)
        sections.append(NodeSection(key=key, label=label, ok=ok, summary=summary, details=details))
    return sections


def _summarize_section(key: str, d: dict) -> str:
    if key == "server":
        return f"{d.get('redis_version','?')} · uptime {d.get('uptime_in_days','?')}d"
    if key == "clients":
        return f"connected={d.get('connected_clients','?')}"
    if key == "memory":
        used = d.get("used_memory_human", "?")
        peak = d.get("used_memory_peak_human", "?")
        return f"used={used} · peak={peak}"
    if key == "persistence":
        rdb = d.get("rdb_last_bgsave_status", "?")
        aof = "on" if str(d.get("aof_enabled", "0")) == "1" else "off"
        return f"rdb={rdb} · aof={aof}"
    if key == "stats":
        ops = d.get("instantaneous_ops_per_sec", "?")
        hits = d.get("keyspace_hits", 0) or 0
        misses = d.get("keyspace_misses", 0) or 0
        try:
            ratio = float(hits) / max(1, float(hits) + float(misses))
            return f"ops/s={ops} · hit_ratio={ratio:.2%}"
        except (TypeError, ValueError):
            return f"ops/s={ops}"
    if key == "replication":
        role = d.get("role", "?")
        if role == "master":
            return f"role=master · slaves={d.get('connected_slaves',0)}"
        return f"role={role} · link={d.get('master_link_status','?')}"
    if key == "cluster":
        en = str(d.get("cluster_enabled", "0")) == "1"
        return "enabled" if en else "disabled"
    if key == "keyspace":
        return " · ".join(f"{k}({len(str(v))}B)" for k, v in d.items())
    if key == "commandstats":
        return f"{len(d)} commands"
    return ""


def _section_ok(key: str, d: dict) -> bool:
    if key == "persistence":
        # rdb_last_bgsave_status=ok
        st = str(d.get("rdb_last_bgsave_status", "ok"))
        return st == "ok"
    if key == "replication":
        role = d.get("role")
        if role == "slave":
            return str(d.get("master_link_status", "down")) == "up"
    return True


def _detect_deployment(node: NodeReport) -> str:
    cluster = _section(node, "cluster")
    if cluster and str(cluster.details.get("cluster_enabled", "0")) == "1":
        return "CLUSTER"
    repl = _section(node, "replication")
    if repl:
        role = str(repl.details.get("role", ""))
        slaves = int(repl.details.get("connected_slaves", 0) or 0)
        if role == "master" and slaves > 0:
            return "REPLICATION"
        if role == "slave":
            return "REPLICATION"
    return "STANDALONE"


def _extract_replicas(node: NodeReport) -> list[tuple[str, int]]:
    repl = _section(node, "replication")
    if not repl:
        return []
    out: list[tuple[str, int]] = []
    for k, v in repl.details.items():
        if k.startswith("slave") and isinstance(v, str) and "ip=" in v:
            # parse "ip=...,port=...,state=...,offset=...,lag=..."
            parts = {p.split("=", 1)[0]: p.split("=", 1)[1] for p in v.split(",") if "=" in p}
            ip = parts.get("ip")
            try:
                port = int(parts.get("port", 0))
            except ValueError:
                port = 0
            if ip and port:
                out.append((ip, port))
    return out


def _extract_cluster_nodes(node: NodeReport) -> list[tuple[str, int]]:
    # Cluster info: nếu cluster_enabled=1 → cluster nodes phải fetch riêng (CLUSTER NODES)
    # Probe đã không fetch ở step 1. Thử lấy từ replication section trước.
    # Trong pilot, fall back: nếu không có data → trả empty
    # (Phase 2 sẽ add explicit CLUSTER NODES call ở _probe_node)
    return _extract_replicas(node)


def _section(node: NodeReport, key: str) -> NodeSection | None:
    for s in node.sections:
        if s.key == key:
            return s
    return None


def _derive_issues(entry: NodeReport, nodes: list[NodeReport], input_: CheckInput) -> list[Issue]:
    issues: list[Issue] = []

    # Unreachable peers
    unreachable = [n for n in nodes if not n.reachable]
    if unreachable and entry.reachable:
        for n in unreachable:
            issues.append(
                Issue(
                    severity="CRITICAL",
                    category="REDIS",
                    title=f"Node unreachable: {n.host}:{n.port}",
                    message=n.error or "connection failed",
                )
            )

    mem = _section(entry, "memory")
    cli = _section(entry, "clients")
    stats = _section(entry, "stats")
    persist = _section(entry, "persistence")
    repl = _section(entry, "replication")

    # 1) Memory threshold
    if mem and input_.max_used_memory_mb:
        try:
            used = int(mem.details.get("used_memory", 0))
            used_mb = used // (1024 * 1024)
            if used_mb > input_.max_used_memory_mb:
                issues.append(
                    Issue(
                        severity="WARNING",
                        category="REDIS",
                        title="High used_memory",
                        message=f"{used_mb}MB > threshold {input_.max_used_memory_mb}MB",
                    )
                )
        except (TypeError, ValueError):
            pass

    # 2) Fragmentation ratio
    if mem:
        try:
            frag = float(mem.details.get("mem_fragmentation_ratio", 1.0))
            if frag > 1.5:
                issues.append(
                    Issue(
                        severity="WARNING",
                        category="REDIS",
                        title="High memory fragmentation",
                        message=f"mem_fragmentation_ratio={frag:.2f} (>1.5)",
                    )
                )
        except (TypeError, ValueError):
            pass

    # 3) Connected clients threshold
    if cli and input_.max_connected_clients:
        try:
            cc = int(cli.details.get("connected_clients", 0))
            if cc > input_.max_connected_clients:
                issues.append(
                    Issue(
                        severity="WARNING",
                        category="REDIS",
                        title="High connected_clients",
                        message=f"{cc} > threshold {input_.max_connected_clients}",
                    )
                )
        except (TypeError, ValueError):
            pass

    # 4) Rejected connections (historical)
    if stats:
        try:
            rej = int(stats.details.get("rejected_connections", 0))
            if rej > 0:
                issues.append(
                    Issue(
                        severity="WARNING",
                        category="REDIS",
                        title=f"{rej} rejected connections",
                        message="maxclients limit hit at some point",
                    )
                )
        except (TypeError, ValueError):
            pass

    # 5) Evictions
    if stats:
        try:
            ev = int(stats.details.get("evicted_keys", 0))
            if ev > 0:
                issues.append(
                    Issue(
                        severity="INFO",
                        category="REDIS",
                        title=f"{ev} evicted keys",
                        message="maxmemory policy active",
                    )
                )
        except (TypeError, ValueError):
            pass

    # 6) Hit ratio
    if stats:
        try:
            hits = float(stats.details.get("keyspace_hits", 0))
            misses = float(stats.details.get("keyspace_misses", 0))
            total = hits + misses
            if total > 1000 and hits / total < 0.5:
                issues.append(
                    Issue(
                        severity="INFO",
                        category="REDIS",
                        title="Low keyspace hit ratio",
                        message=f"hit ratio {hits/total:.1%} (< 50%)",
                    )
                )
        except (TypeError, ValueError, ZeroDivisionError):
            pass

    # 7) Persistence status
    if persist:
        rdb_st = str(persist.details.get("rdb_last_bgsave_status", "ok"))
        if rdb_st != "ok":
            issues.append(
                Issue(
                    severity="CRITICAL",
                    category="REDIS",
                    title="RDB save failed",
                    message=f"rdb_last_bgsave_status={rdb_st}",
                )
            )
        aof_st = str(persist.details.get("aof_last_bgrewrite_status", "ok"))
        if aof_st != "ok":
            issues.append(
                Issue(
                    severity="WARNING",
                    category="REDIS",
                    title="AOF rewrite failed",
                    message=f"aof_last_bgrewrite_status={aof_st}",
                )
            )

    # 8) Replication link
    if repl:
        role = repl.details.get("role")
        if role == "slave":
            link = repl.details.get("master_link_status")
            if link != "up":
                issues.append(
                    Issue(
                        severity="CRITICAL",
                        category="REDIS",
                        title="Replica link down",
                        message=f"master_link_status={link}",
                    )
                )
            try:
                lag = int(repl.details.get("master_last_io_seconds_ago", 0))
                if lag > 30:
                    issues.append(
                        Issue(
                            severity="WARNING",
                            category="REDIS",
                            title="Replica lag high",
                            message=f"master_last_io_seconds_ago={lag}",
                        )
                    )
            except (TypeError, ValueError):
                pass

    # 9) Slowlog spikes
    slow_count = len(entry.slowlog or [])
    if slow_count >= 5:
        worst_us = max((s.duration_us for s in entry.slowlog), default=0)
        issues.append(
            Issue(
                severity="WARNING",
                category="REDIS",
                title=f"{slow_count} slow commands in SLOWLOG",
                message=f"worst duration {worst_us}us",
            )
        )

    return issues


def _score(nodes: list[NodeReport], issues: list[Issue]) -> int:
    score = 100
    # Each unreachable node = -40 (capped at -80 total for nodes)
    node_loss = 0
    for n in nodes:
        if not n.reachable:
            node_loss += 40
    score -= min(node_loss, 80)
    for it in issues:
        if it.severity == "CRITICAL":
            score -= 25
        elif it.severity == "WARNING":
            score -= 10
        else:
            score -= 3
    return max(0, min(100, score))


def _grade(score: int, issues: list[Issue], nodes: list[NodeReport]) -> OverallStatus:
    if all(not n.reachable for n in nodes):
        return "UNREACHABLE"
    sev = {i.severity for i in issues}
    if "CRITICAL" in sev or score <= 30:
        return "CRITICAL"
    if "WARNING" in sev or score <= 70:
        return "WARNING"
    return "HEALTHY"


def _fmt_slowlog_cmd(cmd) -> str:
    if cmd is None:
        return ""
    if isinstance(cmd, (list, tuple)):
        return " ".join(str(c) for c in cmd)
    return str(cmd)


def _to_int(v) -> int | None:
    if v is None:
        return None
    try:
        return int(v)
    except (TypeError, ValueError):
        return None
