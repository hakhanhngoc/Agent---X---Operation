"""Kafka probe — cluster metadata + topics + consumer groups + lag.

Lib: aiokafka. Sử dụng AIOKafkaAdminClient + AIOKafkaConsumer (for end_offsets).
Lưu ý: AdminClient APIs trong aiokafka tương đối hạn chế so với kafka-python admin;
implement list_consumer_groups + describe + lag bằng cách kết hợp Admin + Consumer.
"""

from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone

from .models import (
    BrokerInfo,
    CheckInput,
    ConsumerGroupLag,
    HealthReport,
    Issue,
    OverallStatus,
    PartitionInfo,
    TopicInfo,
)


def _bootstrap(input_: CheckInput) -> list[str]:
    if input_.bootstrap_servers:
        return input_.bootstrap_servers
    if input_.host:
        return [f"{input_.host}:{input_.port}"]
    return []


async def run_check(input_: CheckInput, history_id: str, started: float) -> HealthReport:
    issues: list[Issue] = []
    brokers: list[BrokerInfo] = []
    topics: list[TopicInfo] = []
    groups: list[ConsumerGroupLag] = []
    cluster_id: str | None = None
    controller_id: int | None = None

    bs = _bootstrap(input_)
    if not bs:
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
            issues=[
                Issue(
                    severity="CRITICAL",
                    category="KAFKA",
                    title="No bootstrap server",
                    message="CI thiếu host:port hoặc bootstrap_servers.",
                )
            ],
            summary={},
        )

    sasl_kwargs = _sasl_kwargs(input_)
    timeout_ms = input_.timeout_seconds * 1000

    admin = None
    consumer = None
    try:
        from aiokafka.admin import AIOKafkaAdminClient  # type: ignore
        from aiokafka import AIOKafkaConsumer  # type: ignore
    except ImportError:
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
            issues=[
                Issue(
                    severity="CRITICAL",
                    category="KAFKA",
                    title="aiokafka not installed",
                    message="pip install aiokafka",
                )
            ],
            summary={},
        )

    try:
        admin = AIOKafkaAdminClient(
            bootstrap_servers=bs,
            client_id=f"agentx-kafka-agent-{input_.ci_id}",
            request_timeout_ms=timeout_ms,
            **sasl_kwargs,
        )
        consumer = AIOKafkaConsumer(
            bootstrap_servers=bs,
            client_id=f"agentx-kafka-agent-{input_.ci_id}-cons",
            request_timeout_ms=timeout_ms,
            **sasl_kwargs,
            enable_auto_commit=False,
            group_id=None,
        )

        await asyncio.wait_for(admin.start(), timeout=input_.timeout_seconds)
        await asyncio.wait_for(consumer.start(), timeout=input_.timeout_seconds)
    except Exception as e:  # noqa: BLE001
        duration_ms = int((time.perf_counter() - started) * 1000)
        if admin:
            try:
                await admin.close()
            except Exception:  # noqa: BLE001
                pass
        if consumer:
            try:
                await consumer.stop()
            except Exception:  # noqa: BLE001
                pass
        return HealthReport(
            id=history_id,
            ci_id=input_.ci_id,
            ci_code=input_.ci_code,
            ci_name=input_.ci_name,
            checked_at=datetime.now(timezone.utc),
            duration_ms=duration_ms,
            overall_status="UNREACHABLE",
            health_score=0,
            issues=[
                Issue(
                    severity="CRITICAL",
                    category="KAFKA",
                    title="Cannot reach Kafka cluster",
                    message=f"{type(e).__name__}: {e}",
                )
            ],
            summary={"bootstrap_servers": bs},
        )

    try:
        # 1) Cluster metadata via consumer's underlying client
        try:
            md = consumer._client.cluster  # noqa: SLF001 — aiokafka exposes
            cluster_id = getattr(md, "cluster_id", None)
            try:
                controller_id = md.controller.nodeId if md.controller else None
            except Exception:  # noqa: BLE001
                controller_id = None
            for b in md.brokers():
                brokers.append(
                    BrokerInfo(
                        node_id=b.nodeId,
                        host=b.host,
                        port=b.port,
                        rack=getattr(b, "rack", None),
                        reachable=True,
                    )
                )
        except Exception as e:  # noqa: BLE001
            issues.append(
                Issue(
                    severity="WARNING",
                    category="KAFKA",
                    title="Cannot read cluster metadata",
                    message=str(e),
                )
            )

        # 2) Topics — Admin list + per-topic metadata
        try:
            topic_names_all = await asyncio.wait_for(
                admin.list_topics(), timeout=input_.timeout_seconds
            )
        except Exception as e:  # noqa: BLE001
            topic_names_all = []
            issues.append(
                Issue(
                    severity="WARNING",
                    category="KAFKA",
                    title="Cannot list topics",
                    message=str(e),
                )
            )

        # Filter+sort + apply limit (keep internal __ topics last)
        topic_names_all = sorted(
            topic_names_all,
            key=lambda n: (n.startswith("_"), n),
        )
        topic_names = topic_names_all[: input_.topic_limit]

        if topic_names:
            try:
                tmd = await asyncio.wait_for(
                    admin.describe_topics(topic_names), timeout=input_.timeout_seconds
                )
            except Exception as e:  # noqa: BLE001
                tmd = []
                issues.append(
                    Issue(
                        severity="WARNING",
                        category="KAFKA",
                        title="Cannot describe topics",
                        message=str(e),
                    )
                )

            for t in tmd:
                name = t.get("topic")
                if not name:
                    continue
                partitions: list[PartitionInfo] = []
                rep_factor = 0
                for p in t.get("partitions") or []:
                    leader = p.get("leader")
                    replicas = list(p.get("replicas") or [])
                    isr = list(p.get("isr") or [])
                    offline = leader is None or leader == -1
                    urp = len(isr) < len(replicas) and not offline
                    rep_factor = max(rep_factor, len(replicas))
                    partitions.append(
                        PartitionInfo(
                            partition=int(p.get("partition", 0)),
                            leader=None if offline else int(leader),
                            replicas=[int(x) for x in replicas],
                            isr=[int(x) for x in isr],
                            under_replicated=urp,
                            offline=offline,
                        )
                    )
                ti = TopicInfo(
                    name=name,
                    partition_count=len(partitions),
                    replication_factor=rep_factor,
                    internal=name.startswith("_"),
                    partitions=partitions,
                    under_replicated=sum(1 for p in partitions if p.under_replicated),
                    offline=sum(1 for p in partitions if p.offline),
                )
                topics.append(ti)

        # 3) Consumer groups — list + describe (option A: all groups)
        try:
            group_list_raw = await asyncio.wait_for(
                admin.list_consumer_groups(), timeout=input_.timeout_seconds
            )
            # aiokafka returns list[tuple[group_id, protocol_type]]
            group_ids = [
                (g[0] if isinstance(g, (list, tuple)) else getattr(g, "group_id", str(g)))
                for g in (group_list_raw or [])
            ]
        except Exception as e:  # noqa: BLE001
            group_ids = []
            issues.append(
                Issue(
                    severity="INFO",
                    category="KAFKA",
                    title="Cannot list consumer groups",
                    message=str(e),
                )
            )

        # Probe lag song song mỗi group
        if group_ids:
            lag_results = await asyncio.gather(
                *[
                    _group_lag(admin, consumer, gid, input_.timeout_seconds)
                    for gid in group_ids
                ],
                return_exceptions=True,
            )
            for gid, res in zip(group_ids, lag_results):
                if isinstance(res, ConsumerGroupLag):
                    groups.append(res)
                elif isinstance(res, Exception):
                    issues.append(
                        Issue(
                            severity="INFO",
                            category="KAFKA",
                            title=f"Group lag probe failed: {gid}",
                            message=f"{type(res).__name__}: {res}",
                        )
                    )
    finally:
        try:
            if admin:
                await admin.close()
        except Exception:  # noqa: BLE001
            pass
        try:
            if consumer:
                await consumer.stop()
        except Exception:  # noqa: BLE001
            pass

    # ---------- Aggregate issues ----------
    issues.extend(_derive_issues(brokers, topics, groups, controller_id, input_))

    score = _score(brokers, topics, groups, issues)
    status = _grade(score, issues, brokers)

    total_partitions = sum(t.partition_count for t in topics)
    total_urp = sum(t.under_replicated for t in topics)
    total_offline = sum(t.offline for t in topics)
    max_lag = max((g.max_lag for g in groups), default=0)

    summary = {
        "bootstrap_servers": bs,
        "broker_count": len(brokers),
        "topic_count": len(topics),
        "partition_count": total_partitions,
        "under_replicated_partitions": total_urp,
        "offline_partitions": total_offline,
        "consumer_group_count": len(groups),
        "max_lag": max_lag,
        "controller_id": controller_id,
    }
    if cluster_id:
        summary["cluster_id"] = cluster_id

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
        cluster_id=cluster_id,
        controller_id=controller_id,
        brokers=brokers,
        topics=topics,
        consumer_groups=groups,
        issues=issues,
        summary=summary,
    )


async def _group_lag(admin, consumer, group_id: str, timeout: int) -> ConsumerGroupLag:
    """Compute total lag = end_offset - committed_offset for tất cả partition group đăng ký."""
    from aiokafka.structs import TopicPartition  # type: ignore

    out = ConsumerGroupLag(group_id=group_id)

    # 1) Describe group to get state + members
    try:
        desc = await asyncio.wait_for(
            admin.describe_consumer_groups([group_id]), timeout=timeout
        )
        for d in desc or []:
            if not isinstance(d, dict):
                continue
            if d.get("group_id") != group_id:
                continue
            out.state = d.get("state") or d.get("group_state")
            members = d.get("members") or []
            out.members = len(members)
    except Exception:  # noqa: BLE001
        pass

    # 2) Committed offsets
    try:
        committed = await asyncio.wait_for(
            admin.list_consumer_group_offsets(group_id), timeout=timeout
        )
    except Exception:  # noqa: BLE001
        committed = {}

    if not committed:
        return out

    # Group by topic
    tps: list = []
    committed_map: dict = {}
    for tp, om in committed.items():
        # tp is TopicPartition; om has .offset attribute or is int
        try:
            offset = om.offset if hasattr(om, "offset") else int(om)
        except Exception:  # noqa: BLE001
            offset = -1
        committed_map[(tp.topic, tp.partition)] = offset
        tps.append(TopicPartition(tp.topic, tp.partition))

    if not tps:
        return out

    # 3) End offsets
    try:
        end = await asyncio.wait_for(consumer.end_offsets(tps), timeout=timeout)
    except Exception:  # noqa: BLE001
        end = {}

    total_lag = 0
    max_lag = 0
    per_partition: list[dict] = []
    topics_set: set[str] = set()
    for tp in tps:
        end_off = end.get(tp)
        if end_off is None:
            continue
        com_off = committed_map.get((tp.topic, tp.partition), -1)
        if com_off is None or com_off < 0:
            lag = end_off  # nếu chưa commit, lag = full end_offset
        else:
            lag = max(0, int(end_off) - int(com_off))
        total_lag += lag
        max_lag = max(max_lag, lag)
        topics_set.add(tp.topic)
        per_partition.append({
            "topic": tp.topic,
            "partition": tp.partition,
            "committed": int(com_off) if com_off is not None else None,
            "end": int(end_off),
            "lag": lag,
        })

    # Bound per_partition (response không quá to)
    per_partition.sort(key=lambda r: -r["lag"])
    out.per_partition = per_partition[:50]
    out.total_lag = total_lag
    out.max_lag = max_lag
    out.topics = sorted(topics_set)
    return out


def _sasl_kwargs(input_: CheckInput) -> dict:
    kw: dict = {"security_protocol": input_.security_protocol}
    if input_.security_protocol in ("SASL_PLAINTEXT", "SASL_SSL"):
        if input_.sasl_mechanism:
            kw["sasl_mechanism"] = input_.sasl_mechanism
        if input_.sasl_username:
            kw["sasl_plain_username"] = input_.sasl_username
        if input_.sasl_password:
            kw["sasl_plain_password"] = input_.sasl_password
    if input_.security_protocol in ("SSL", "SASL_SSL"):
        # aiokafka doesn't expose easy SSL toggle without ssl_context; pilot keep default (system trust)
        pass
    return kw


def _derive_issues(
    brokers: list[BrokerInfo],
    topics: list[TopicInfo],
    groups: list[ConsumerGroupLag],
    controller_id: int | None,
    input_: CheckInput,
) -> list[Issue]:
    issues: list[Issue] = []

    # Controller
    if controller_id is None:
        issues.append(
            Issue(
                severity="CRITICAL",
                category="KAFKA",
                title="No active controller",
                message="Cluster has no controller broker — election in progress hoặc split-brain.",
            )
        )

    # Single broker note
    if len(brokers) == 1:
        issues.append(
            Issue(
                severity="INFO",
                category="KAFKA",
                title="Single-broker cluster",
                message="No replication; broker failure = full outage.",
            )
        )

    # Partition issues
    offline = sum(t.offline for t in topics)
    urp = sum(t.under_replicated for t in topics)
    if offline > input_.max_offline_partitions:
        # List worst topics
        worst = sorted(topics, key=lambda t: -t.offline)[:5]
        names = ", ".join(f"{t.name}({t.offline})" for t in worst if t.offline > 0)
        issues.append(
            Issue(
                severity="CRITICAL",
                category="KAFKA",
                title=f"{offline} offline partitions",
                message=f"Topics: {names}" if names else "data unavailable",
            )
        )
    if urp > input_.max_urp_warn:
        worst = sorted(topics, key=lambda t: -t.under_replicated)[:5]
        names = ", ".join(f"{t.name}({t.under_replicated})" for t in worst if t.under_replicated > 0)
        issues.append(
            Issue(
                severity="WARNING",
                category="KAFKA",
                title=f"{urp} under-replicated partitions",
                message=f"Topics: {names}" if names else "rebalance in progress hoặc broker lag",
            )
        )

    # Replication factor = 1
    rf1 = [t.name for t in topics if not t.internal and t.replication_factor < 2]
    if rf1:
        issues.append(
            Issue(
                severity="WARNING",
                category="KAFKA",
                title=f"{len(rf1)} topic(s) with RF=1",
                message="No fault tolerance. First 5: " + ", ".join(rf1[:5]),
            )
        )

    # Consumer lag
    crit_groups = [g for g in groups if g.max_lag >= input_.max_lag_critical]
    warn_groups = [
        g for g in groups
        if g.max_lag >= input_.max_lag_warn and g.max_lag < input_.max_lag_critical
    ]
    if crit_groups:
        worst = sorted(crit_groups, key=lambda g: -g.max_lag)[:5]
        msg = ", ".join(f"{g.group_id}({g.max_lag})" for g in worst)
        issues.append(
            Issue(
                severity="CRITICAL",
                category="KAFKA",
                title=f"{len(crit_groups)} group(s) with high lag",
                message=f"max_lag >= {input_.max_lag_critical}. Worst: {msg}",
            )
        )
    if warn_groups:
        worst = sorted(warn_groups, key=lambda g: -g.max_lag)[:5]
        msg = ", ".join(f"{g.group_id}({g.max_lag})" for g in worst)
        issues.append(
            Issue(
                severity="WARNING",
                category="KAFKA",
                title=f"{len(warn_groups)} group(s) with elevated lag",
                message=f"max_lag >= {input_.max_lag_warn}. Worst: {msg}",
            )
        )

    # Empty groups w/ stable members
    rebalancing = [g for g in groups if (g.state or "").lower().startswith("preparingrebalance")]
    if rebalancing:
        issues.append(
            Issue(
                severity="WARNING",
                category="KAFKA",
                title=f"{len(rebalancing)} consumer group(s) rebalancing",
                message=", ".join(g.group_id for g in rebalancing[:5]),
            )
        )

    return issues


def _score(
    brokers: list[BrokerInfo],
    topics: list[TopicInfo],
    groups: list[ConsumerGroupLag],
    issues: list[Issue],
) -> int:
    score = 100
    for it in issues:
        if it.severity == "CRITICAL":
            score -= 25
        elif it.severity == "WARNING":
            score -= 10
        else:
            score -= 3
    if not brokers:
        score -= 50
    return max(0, min(100, score))


def _grade(score: int, issues: list[Issue], brokers: list[BrokerInfo]) -> OverallStatus:
    if not brokers:
        return "UNREACHABLE"
    sev = {i.severity for i in issues}
    if "CRITICAL" in sev or score <= 30:
        return "CRITICAL"
    if "WARNING" in sev or score <= 70:
        return "WARNING"
    return "HEALTHY"
