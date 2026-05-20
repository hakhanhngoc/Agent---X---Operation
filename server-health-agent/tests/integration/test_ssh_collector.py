"""Integration test — collector qua mock SSH (không cần server thật).

Patch `AsyncSSHClient.run_commands_parallel` để trả lại mock outputs từ fixtures.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest

from server_agent.collector.collector import ServerCollector
from server_agent.collector.commands import ALL_COMMANDS
from server_agent.collector.ssh_client import CommandResult
from server_agent.models.input import ServerInput
from tests.fixtures.mock_ssh_outputs import CRITICAL_SERVER, HEALTHY_SERVER


def _mock_results(outputs: dict[str, str]) -> list[CommandResult]:
    """Convert dict[command_name] = stdout → list[CommandResult] theo thứ tự ALL_COMMANDS."""
    results = []
    for cmd_def in ALL_COMMANDS.values():
        stdout = outputs.get(cmd_def.name, "")
        results.append(
            CommandResult(
                command=cmd_def.cmd,
                stdout=stdout,
                stderr="",
                exit_code=0,
                duration_ms=10.0,
            )
        )
    return results


@pytest.mark.asyncio
async def test_collect_healthy_server():
    server = ServerInput(
        ip="10.0.0.1",
        username="monitor",
        password="x",
        hostname="healthy-host",
    )
    with (
        patch("server_agent.collector.collector.AsyncSSHClient") as MockCls,
    ):
        instance = MockCls.return_value
        instance.__aenter__ = AsyncMock(return_value=instance)
        instance.__aexit__ = AsyncMock(return_value=None)
        instance.run_commands_parallel = AsyncMock(return_value=_mock_results(HEALTHY_SERVER))

        raw = await ServerCollector().collect_single(server)

    assert raw.server_ip == "10.0.0.1"
    assert raw.hostname == "healthy-host"
    assert raw.collection_errors == []
    assert raw.metrics.cpu.num_cpu_cores == 8
    assert raw.metrics.cpu.cpu_load_avg_1m == 0.45
    assert raw.metrics.ram.ram_total_mb == 16000
    assert raw.metrics.ram.ram_used_percent == 25.0
    assert len(raw.metrics.disk.partitions) == 2


@pytest.mark.asyncio
async def test_collect_critical_server_flags_issues():
    from server_agent.analyzer.analyzer import Analyzer
    from server_agent.analyzer.thresholds import Thresholds

    server = ServerInput(ip="10.0.0.2", username="monitor", password="x")
    with patch("server_agent.collector.collector.AsyncSSHClient") as MockCls:
        instance = MockCls.return_value
        instance.__aenter__ = AsyncMock(return_value=instance)
        instance.__aexit__ = AsyncMock(return_value=None)
        instance.run_commands_parallel = AsyncMock(return_value=_mock_results(CRITICAL_SERVER))
        raw = await ServerCollector().collect_single(server)

    issues = Analyzer(Thresholds()).analyze(raw.metrics)
    severities = {i.severity for i in issues}
    categories = {i.category for i in issues}
    assert "CRITICAL" in severities
    assert "RAM" in categories       # 95% used
    assert "DISK" in categories      # / dùng 95%
    assert "NETWORK" in categories   # CLOSE_WAIT cao
    assert "SYSTEM" in categories    # systemd failed


@pytest.mark.asyncio
async def test_collect_unsupported_os():
    server = ServerInput(
        ip="10.0.0.3",
        os_type="windows",
        username="admin",
        password="x",
    )
    raw = await ServerCollector().collect_single(server)
    assert raw.collection_errors
    assert "windows" in raw.collection_errors[0].lower()


@pytest.mark.asyncio
async def test_collect_unreachable():
    from server_agent.collector.ssh_client import SSHConnectError

    server = ServerInput(ip="10.0.0.4", username="monitor", password="x")
    with patch("server_agent.collector.collector.AsyncSSHClient") as MockCls:
        instance = MockCls.return_value
        instance.__aenter__ = AsyncMock(side_effect=SSHConnectError("Không kết nối được 10.0.0.4"))
        instance.__aexit__ = AsyncMock(return_value=None)

        raw = await ServerCollector().collect_single(server)
    assert raw.collection_errors
    assert "Không kết nối được" in raw.collection_errors[0]
