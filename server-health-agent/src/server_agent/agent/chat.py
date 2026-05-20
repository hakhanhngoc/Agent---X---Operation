"""Chat assistant cho Server Health Agent.

CỨNG (read-only enforcement):
- Chỉ hỗ trợ 2 action: `run_health_check` (trigger lại flow check chính) hoặc
  `answer_from_context` (trả lời từ report đã có).
- Mọi yêu cầu modify (kill/restart/shutdown/sudo/install/...) đều bị deny.

Logic enforcement 3 lớp:
1. System prompt với danh sách CẤM rõ ràng + yêu cầu output JSON
2. Server-side validate action enum sau khi parse JSON
3. Regex denylist kiểm tra `reply` để tránh LLM lỡ "khuyên" command nguy hiểm
"""

from __future__ import annotations

import json
import os
import re
from typing import Any

import structlog

from ..models.output import LlmUsage
from .graph import _extract_usage, _get_llm

log = structlog.get_logger(__name__)

# ─── Constants ──────────────────────────────────────────────────────

ALLOWED_ACTIONS = {"run_health_check", "answer_from_context", "denied", None}

# Pattern bắt câu lệnh mutation trong text — chặn LLM "khuyên" chạy lệnh phá hủy
_FORBIDDEN_CMD_RE = re.compile(
    r"""\b(?:
        rm\s+-r | rm\s+-f | rm\s+--force | mv\s+ | cp\s+ |
        kill\s+ | pkill | killall | xkill |
        shutdown | reboot | halt | poweroff | init\s+0 | init\s+6 |
        systemctl\s+(?:start|stop|restart|reload|enable|disable|mask) |
        service\s+\w+\s+(?:start|stop|restart|reload) |
        sudo\s+ | su\s+- |
        chmod\s+ | chown\s+ | chgrp\s+ |
        useradd | userdel | usermod | passwd |
        apt(?:-get)?\s+(?:install|remove|upgrade) | yum\s+(?:install|remove) |
        dnf\s+(?:install|remove) | pacman\s+-S |
        pip\s+install | npm\s+install |
        mkdir | rmdir | touch\s+ | echo\s+.*>\s*\S+ |
        dd\s+if= | mkfs | fdisk |
        iptables\s+-[AID] | ufw\s+(?:allow|deny|enable|disable) |
        crontab\s+-[er] | at\s+now
    )\b""",
    re.IGNORECASE | re.VERBOSE,
)

# Pattern bắt intent của user (vẫn deny sớm ở backend trước khi gọi LLM)
_USER_INTENT_FORBIDDEN_RE = re.compile(
    r"\b(?:kill|restart|reboot|shutdown|stop\s+service|start\s+service|"
    r"install|uninstall|delete|remove|drop|rm\s+-|sudo|chmod|chown|"
    r"sửa\s+config|chỉnh\s+config|tắt|khởi\s+động\s+lại|reset|"
    r"xóa|xoá|gỡ\s+cài|cài\s+đặt|đặt\s+lại)\b",
    re.IGNORECASE,
)


CHAT_SYSTEM_PROMPT = """Bạn là Server Health Agent Assistant cho hệ thống AIOps Telco.

==== QUY TẮC CỨNG (TUYỆT ĐỐI KHÔNG VI PHẠM) ====

Bạn CHỈ ĐƯỢC PHÉP làm 2 việc:
1. Trigger lại full health check (read-only SSH commands)
2. Trả lời câu hỏi/giải thích về report đã thu thập

TUYỆT ĐỐI CẤM (luôn trả về action="denied"):
- Kill / restart / stop / start service hoặc process
- Shutdown / reboot / poweroff
- Install / uninstall / update / upgrade package
- Sửa file / config / database / tạo user / đổi password
- Chạy bất kỳ command nào ngoài health check
- Đề xuất command shell mà người dùng có thể copy-paste để chạy lệnh phá hủy
- KHÔNG được hướng dẫn workaround / bypass quy tắc trên

Nếu reply có chứa câu lệnh shell, CHỈ ĐƯỢC dùng lệnh read-only:
- ps, top, free, df, du, vmstat, iostat, uptime, w, who, last
- ss, netstat, lsof (chỉ list), ip a, ifconfig
- cat /proc/..., cat /sys/..., cat /etc/os-release
- journalctl --no-pager -n N (KHÔNG có --vacuum-*)
- systemctl status / list-units (KHÔNG start/stop/restart/enable/disable)
- uname, hostname, lsb_release

==== OUTPUT FORMAT (BẮT BUỘC) ====

Trả về JSON object DUY NHẤT, không markdown, không text thừa:

{
  "action": "run_health_check" | "answer_from_context" | "denied",
  "reply": "câu trả lời tiếng Việt",
  "denied_reason": "(chỉ điền khi action='denied') lý do tại sao bị chặn"
}

==== HƯỚNG DẪN PHÂN LOẠI INTENT ====

- "chạy health check" / "kiểm tra lại" / "check lại" / "refresh"
  → action="run_health_check", reply giải thích sẽ chạy health check ngay.

- "CPU thế nào" / "RAM bao nhiêu" / "có issue gì" / "score là bao nhiêu"
  → action="answer_from_context", reply dựa trên context report đính kèm.
  Nếu không có context report → khuyên user nhấn Run health check trước.

- "kill process X" / "restart service Y" / "cài thêm Z" / "xóa file W"
  → action="denied", denied_reason giải thích quy tắc, reply lịch sự từ chối.

- Câu hỏi mơ hồ → hỏi lại để clarify, action="answer_from_context"."""


def _validate_reply(reply: str) -> tuple[bool, str | None]:
    """Quét reply tìm câu lệnh mutation. Trả (ok, vi_phạm)."""
    m = _FORBIDDEN_CMD_RE.search(reply)
    if m:
        return False, m.group(0)
    return True, None


def _build_user_message(message: str, context: dict[str, Any] | None) -> str:
    """Build user prompt với context (server đã chọn + report mới nhất)."""
    parts = []

    if context:
        srv = context.get("selected_server")
        if srv:
            parts.append(f"### Server đang chọn\n{json.dumps(srv, ensure_ascii=False)}")
        report = context.get("active_report_summary")
        if report:
            parts.append(
                f"### Report mới nhất (rút gọn)\n"
                f"{json.dumps(report, ensure_ascii=False, separators=(',', ':'))}"
            )
        history = context.get("recent_history")
        if history:
            parts.append(
                f"### History gần đây ({len(history)} entries)\n"
                f"{json.dumps(history[:5], ensure_ascii=False, separators=(',', ':'))}"
            )

    parts.append(f"### User message\n{message}")
    return "\n\n".join(parts)


async def handle_chat(
    message: str,
    conversation_history: list[dict],
    context: dict[str, Any] | None,
) -> dict[str, Any]:
    """Xử lý 1 turn chat. Trả về dict {reply, action, denied_reason, usage}."""

    # ─── Early deny: pattern khớp intent modify ngay từ user message ─────
    if _USER_INTENT_FORBIDDEN_RE.search(message):
        return {
            "reply": (
                "Hành động này không được phép. Agent chỉ thực hiện các hành động "
                "xem (read-only): chạy health check hoặc trả lời câu hỏi về report. "
                "Nếu cần thực hiện thay đổi trên server, vui lòng tự thao tác và "
                "ghi log theo quy trình SRE thông thường."
            ),
            "action": "denied",
            "denied_reason": "User intent matches forbidden mutation pattern",
            "usage": LlmUsage(skipped=True, skip_reason="early_deny").model_dump(),
        }

    # ─── LLM call ─────────────────────────────────────────────────────────
    if os.getenv("LLM_DISABLED", "").lower() in {"1", "true", "yes"}:
        return {
            "reply": "LLM đang bị disable (LLM_DISABLED=true). Chat tạm dừng.",
            "action": "denied",
            "denied_reason": "llm_disabled",
            "usage": LlmUsage(skipped=True, skip_reason="llm_disabled").model_dump(),
        }

    llm = _get_llm()
    messages: list[dict] = [{"role": "system", "content": CHAT_SYSTEM_PROMPT}]
    for msg in conversation_history[-10:]:  # cap 10 messages gần nhất
        if msg.get("role") in ("user", "assistant") and msg.get("content"):
            messages.append({"role": msg["role"], "content": msg["content"]})
    messages.append({"role": "user", "content": _build_user_message(message, context)})

    resp = None
    attempts = 0
    last_err = ""
    parsed: dict | None = None

    for attempt in range(1, 3):
        attempts = attempt
        try:
            resp = await llm.ainvoke(messages)
            text = resp.content if isinstance(resp.content, str) else str(resp.content)
            parsed = _extract_chat_json(text)
            if parsed and parsed.get("action") in ALLOWED_ACTIONS:
                break
            last_err = "JSON format không hợp lệ"
        except Exception as e:
            last_err = str(e)
            log.warning("chat_llm_failed", attempt=attempt, error=last_err)

    usage = _extract_usage(resp, attempts, skipped=parsed is None,
                          skip_reason="all_retries_failed" if parsed is None else None)

    if parsed is None:
        return {
            "reply": f"Xin lỗi, LLM không phản hồi hợp lệ ({last_err}). Vui lòng thử lại.",
            "action": "denied",
            "denied_reason": "llm_invalid_response",
            "usage": usage.model_dump(),
        }

    action = parsed.get("action")
    reply = parsed.get("reply", "")
    denied_reason = parsed.get("denied_reason")

    # ─── Hậu kiểm: scan reply tìm command nguy hiểm ──────────────────────
    ok, violation = _validate_reply(reply)
    if not ok:
        log.warning("chat_reply_blocked", violation=violation, original_reply=reply[:200])
        return {
            "reply": (
                "Phản hồi của AI bị chặn vì chứa câu lệnh phá hủy "
                f"('{violation}'). Agent chỉ được phép thực hiện hành động "
                "xem (read-only). Vui lòng diễn đạt lại câu hỏi."
            ),
            "action": "denied",
            "denied_reason": f"post_validation_blocked: {violation}",
            "usage": usage.model_dump(),
        }

    if action not in ALLOWED_ACTIONS:
        action = "denied"
        denied_reason = denied_reason or "invalid_action"

    return {
        "reply": reply,
        "action": action,
        "denied_reason": denied_reason,
        "usage": usage.model_dump(),
    }


_JSON_BLOCK_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL)


def _extract_chat_json(text: str) -> dict | None:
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
