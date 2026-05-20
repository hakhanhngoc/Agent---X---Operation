"""LLM prompts — topology-aware.

Context theo loại topology được inject vào SYSTEM_PROMPT để LLM hiểu
ràng buộc khi đề xuất hành động.
"""

from __future__ import annotations

import json

from ..models.input import TopologyType

SYSTEM_PROMPT_BASE = """Bạn là DBA Senior của Telco. Phân tích sức khỏe DB cluster.

Nguyên tắc CỨNG:
- Read-only, KHÔNG đề xuất DML/DDL phá hủy data.
- Mọi hành động đề xuất cần human approve.
- Khi viết SQL/OS command, chỉ rõ chạy trên node nào.
- Trả JSON đúng schema; tiếng Việt cho field summary.

Đầu vào: cluster info + per-node metrics + topology analysis + correlations.
Đầu ra (JSON, KHÔNG markdown):
{
  "cluster_health_score": int 0-100,
  "cluster_status": "HEALTHY|DEGRADED|CRITICAL|SPLIT_BRAIN|PARTIAL_DOWN|DOWN",
  "data_loss_risk": bool,
  "service_impact": str,
  "root_cause_summary": str,
  "summary_vi": str,
  "recommendations": [
    {
      "priority": int (1=cao nhất),
      "scope": "CLUSTER|NODE|OS",
      "target_node": str | null,
      "action": str,
      "reason": str,
      "risk_if_done": str,
      "risk_if_not_done": str,
      "rollback_plan": str,
      "layer": "OS|DB|REPLICATION|LOG_INVESTIGATION|CLUSTER_CONFIG",
      "requires_approval_level": "L1|L2|L3|DBA|SA",
      "sql_commands": [str],
      "os_commands": [str],
      "requires_maintenance_window": bool
    }
  ]
}"""


TOPOLOGY_CONTEXT: dict[TopologyType, str] = {
    TopologyType.ORACLE_RAC: (
        "Oracle RAC: tất cả instance active. Vấn đề interconnect ảnh hưởng cả cluster. "
        "Đề xuất action cần chỉ rõ node nào."
    ),
    TopologyType.ORACLE_DATAGUARD: (
        "Oracle Data Guard: Primary phục vụ write, Standby chỉ apply redo. "
        "Apply lag quyết định RPO. KHÔNG touch standby khi chưa check protection mode."
    ),
    TopologyType.PG_STREAMING: (
        "PG Streaming Replication: Primary ghi WAL, replica apply WAL liên tục. "
        "Inactive slot giữ WAL → disk có thể đầy. Sync replica: primary chờ replica confirm."
    ),
    TopologyType.PG_PATRONI: (
        "PG Patroni HA: etcd/Consul DCS quyết định leader. Không promote thủ công khi DCS healthy."
    ),
    TopologyType.MYSQL_MASTER_SLAVE: (
        "MySQL Master-Slave: chỉ master nhận write. Async replication có thể lag lớn. "
        "SQL thread error → slave dừng apply. Kiểm tra GTID trước khi promote."
    ),
    TopologyType.MYSQL_GROUP_REPL: (
        "MySQL Group Replication: Paxos consensus, cần majority. transactions_in_queue cao → flow control."
    ),
    TopologyType.MARIADB_GALERA: (
        "MariaDB Galera: multi-master sync. Mọi node có thể write. "
        "Flow control: node chậm làm cả cluster chậm. "
        "Split-brain CỰC KỲ NGUY HIỂM. Cluster_size < (expected/2+1) → mất quorum."
    ),
    TopologyType.MARIADB_MASTER_SLAVE: (
        "MariaDB Master-Slave: tương tự MySQL Master-Slave; có thể có GTID dạng MariaDB."
    ),
}


def build_system_prompt(topology: TopologyType) -> str:
    extra = TOPOLOGY_CONTEXT.get(topology)
    if extra:
        return f"{SYSTEM_PROMPT_BASE}\n\nContext topology: {extra}"
    return SYSTEM_PROMPT_BASE


def build_user_prompt(
    cluster_name: str,
    db_type: str,
    topology: str,
    environment: str,
    expected_node_count: int | None,
    node_payloads: list[dict],
    cluster_issues: list[dict],
    topology_analysis: dict | None,
    replication_health: dict | None,
    cross_node_correlations: list[dict],
    os_db_correlations: list[dict],
) -> str:
    """Build user prompt — compact JSON để tiết kiệm token."""
    payload = {
        "cluster": {
            "name": cluster_name,
            "db_type": db_type,
            "topology": topology,
            "environment": environment,
            "expected_node_count": expected_node_count,
        },
        "nodes": node_payloads,
        "cluster_issues": cluster_issues,
        "topology_analysis": topology_analysis,
        "replication_health": replication_health,
        "cross_node_correlations": cross_node_correlations,
        "os_db_correlations": os_db_correlations,
    }
    return (
        "Dữ liệu cluster check (JSON compact):\n"
        + json.dumps(payload, separators=(",", ":"), default=str, ensure_ascii=False)
        + "\n\nPhân tích và trả JSON theo schema đã định nghĩa."
    )
