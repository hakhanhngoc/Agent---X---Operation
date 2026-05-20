"""System + user prompts cho Claude.

LLM được yêu cầu trả về JSON cấu trúc — node `llm_reasoning` sẽ parse và validate
bằng Pydantic. Nếu invalid → retry (xử lý ở graph.py).
"""

from __future__ import annotations

import json
from typing import Any

SYSTEM_PROMPT = """\
Bạn là SRE Telco senior. Phân tích metrics server Linux + đề xuất xử lý.

RÀNG BUỘC:
- Chỉ đề xuất, KHÔNG tự hành động. Mỗi rec phải dựa evidence từ data, không suy diễn.
- Mọi mô tả tiếng Việt. Tiếng Anh chỉ dùng cho lệnh/identifier.
- Output JSON hợp lệ duy nhất, không kèm prose.

SCHEMA:
{
  "overall_status":"HEALTHY|WARNING|CRITICAL",
  "health_score":<0-100>,
  "llm_analysis_summary":"<3-5 câu tiếng Việt>",
  "recommendations":[{
    "priority":<int, 1=cao nhất>,
    "action":"<lệnh cần làm>",
    "reason":"<dựa data nào>",
    "risk_if_done":"<rủi ro khi áp dụng>",
    "risk_if_not_done":"<rủi ro nếu bỏ>",
    "rollback_plan":"<cách rollback>",
    "requires_approval_level":"L1|L2|L3",
    "commands":["<shell command>"]
  }]
}

health_score: 100=HEALTHY; 70-90=WARNING ổn; 40-69=CRITICAL trong giờ; <40=CRITICAL gấp.
requires_approval_level: L1=ops; L2=lead; L3=manager.
"""


def build_user_prompt(
    server_ip: str,
    hostname: str | None,
    metrics: dict[str, Any],
    issues: list[dict[str, Any]],
    trend: dict[str, Any] | None,
    collection_errors: list[str],
) -> str:
    """Build user prompt compact (không indent, không code fence) — tiết kiệm token."""

    def _j(obj: Any) -> str:
        # separators=(",", ":") + no indent → giảm ~30% token so với indent=2
        return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), default=str)

    parts = [f"Server: {hostname or '-'} ({server_ip})", f"metrics={_j(metrics)}"]
    if issues:
        parts.append(f"issues={_j(issues)}")
    if trend:
        parts.append(f"trend={_j(trend)}")
    if collection_errors:
        parts.append(f"collection_errors={_j(collection_errors)}")
    parts.append(
        "Phân tích → trả JSON đúng schema (overall_status, health_score, "
        "llm_analysis_summary, recommendations). Mỗi recommendation dựa evidence từ data trên."
    )
    return "\n".join(parts)
