"""End-to-end LangGraph flow với mock SSH + mock LLM — không cần network."""

from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from server_agent.agent.graph import ServerAgent
from server_agent.collector.commands import ALL_COMMANDS
from server_agent.collector.ssh_client import CommandResult
from server_agent.models.input import ServerInput
from tests.fixtures.mock_ssh_outputs import CRITICAL_SERVER, HEALTHY_SERVER


def _mock_ssh_results(outputs: dict[str, str]) -> list[CommandResult]:
    return [
        CommandResult(command=c.cmd, stdout=outputs.get(c.name, ""), stderr="", exit_code=0, duration_ms=5.0)
        for c in ALL_COMMANDS.values()
    ]


def _mock_llm_response(payload: dict) -> MagicMock:
    msg = MagicMock()
    msg.content = json.dumps(payload, ensure_ascii=False)
    return msg


@pytest.mark.asyncio
async def test_graph_healthy_e2e():
    llm_payload = {
        "overall_status": "HEALTHY",
        "health_score": 95,
        "llm_analysis_summary": "Server bình thường, không có vấn đề nghiêm trọng.",
        "recommendations": [],
    }

    with (
        patch("server_agent.collector.collector.AsyncSSHClient") as MockSSH,
        patch("server_agent.agent.graph._get_llm") as mock_llm_getter,
    ):
        ssh = MockSSH.return_value
        ssh.__aenter__ = AsyncMock(return_value=ssh)
        ssh.__aexit__ = AsyncMock(return_value=None)
        ssh.run_commands_parallel = AsyncMock(return_value=_mock_ssh_results(HEALTHY_SERVER))

        llm = MagicMock()
        llm.ainvoke = AsyncMock(return_value=_mock_llm_response(llm_payload))
        mock_llm_getter.return_value = llm

        agent = ServerAgent()
        report = await agent.check(
            ServerInput(ip="10.0.0.1", username="monitor", password="x", hostname="healthy")
        )

    assert report.overall_status == "HEALTHY"
    assert report.health_score == 95
    assert report.issues == []
    assert report.llm_analysis_summary.startswith("Server bình thường")


@pytest.mark.asyncio
async def test_graph_critical_e2e_returns_recommendations():
    llm_payload = {
        "overall_status": "CRITICAL",
        "health_score": 35,
        "llm_analysis_summary": "RAM 95%, OOM 5 lần, nghi memory leak ở app Java.",
        "recommendations": [
            {
                "priority": 1,
                "action": "Điều tra memory leak process java",
                "reason": "RAM 95%, OOM killed 5 lần",
                "risk_if_done": "Có thể cần restart service",
                "risk_if_not_done": "OOM crash trong vài giờ",
                "rollback_plan": "systemctl restart java-app",
                "requires_approval_level": "L2",
                "commands": ["jmap -heap <pid>", "jstat -gcutil <pid> 5s 10"],
            }
        ],
    }

    with (
        patch("server_agent.collector.collector.AsyncSSHClient") as MockSSH,
        patch("server_agent.agent.graph._get_llm") as mock_llm_getter,
    ):
        ssh = MockSSH.return_value
        ssh.__aenter__ = AsyncMock(return_value=ssh)
        ssh.__aexit__ = AsyncMock(return_value=None)
        ssh.run_commands_parallel = AsyncMock(return_value=_mock_ssh_results(CRITICAL_SERVER))

        llm = MagicMock()
        llm.ainvoke = AsyncMock(return_value=_mock_llm_response(llm_payload))
        mock_llm_getter.return_value = llm

        agent = ServerAgent()
        report = await agent.check(ServerInput(ip="10.0.0.2", username="monitor", password="x"))

    assert report.overall_status == "CRITICAL"
    assert len(report.recommendations) == 1
    assert report.recommendations[0].requires_approval_level == "L2"
    assert any(i.severity == "CRITICAL" for i in report.issues)


@pytest.mark.asyncio
async def test_graph_unreachable_skips_llm():
    """Khi SSH lỗi connect, LLM phải KHÔNG được gọi và report = UNREACHABLE."""
    from server_agent.collector.ssh_client import SSHConnectError

    with (
        patch("server_agent.collector.collector.AsyncSSHClient") as MockSSH,
        patch("server_agent.agent.graph._get_llm") as mock_llm_getter,
    ):
        ssh = MockSSH.return_value
        ssh.__aenter__ = AsyncMock(side_effect=SSHConnectError("Không kết nối được 10.0.0.99"))
        ssh.__aexit__ = AsyncMock(return_value=None)

        llm = MagicMock()
        llm.ainvoke = AsyncMock()  # phải KHÔNG bị gọi
        mock_llm_getter.return_value = llm

        agent = ServerAgent()
        report = await agent.check(ServerInput(ip="10.0.0.99", username="monitor", password="x"))

    assert report.overall_status == "UNREACHABLE"
    llm.ainvoke.assert_not_called()
