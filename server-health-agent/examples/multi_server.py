"""Check nhiều server song song. Concurrency giới hạn bằng SSH_MAX_CONCURRENT (default 20)."""

from __future__ import annotations

import asyncio

from server_agent import ServerAgent
from server_agent.models import ServerInput

SERVERS = [
    {"ip": "10.1.1.100", "hostname": "app-server-01"},
    {"ip": "10.1.1.101", "hostname": "app-server-02"},
    {"ip": "10.1.1.102", "hostname": "db-server-01"},
]

STATUS_ICON = {"HEALTHY": "✅", "WARNING": "🟡", "CRITICAL": "🔴", "UNREACHABLE": "⚫"}


async def main() -> None:
    server_inputs = [
        ServerInput(
            ip=s["ip"],
            hostname=s["hostname"],
            os_type="linux",
            username="monitor",
            ssh_key_path="/home/user/.ssh/id_rsa",
        )
        for s in SERVERS
    ]
    reports = await ServerAgent().check_multiple(server_inputs)
    for r in reports:
        icon = STATUS_ICON.get(r.overall_status, "❓")
        print(f"{icon} {r.hostname} ({r.server_ip}) — Score: {r.health_score}/100")
        if r.issues:
            print(f"   {len(r.issues)} issues, top: {r.issues[0].title}")


if __name__ == "__main__":
    asyncio.run(main())
