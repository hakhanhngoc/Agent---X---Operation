"""Check 1 server và in report ra terminal."""

from __future__ import annotations

import asyncio

from server_agent import ServerAgent
from server_agent.models import ServerInput


async def main() -> None:
    agent = ServerAgent()
    report = await agent.check(
        ServerInput(
            ip="10.1.1.100",
            os_type="linux",
            username="monitor",
            ssh_key_path="/home/user/.ssh/id_rsa",
            hostname="app-server-01",
        )
    )
    print(report.model_dump_json(indent=2))


if __name__ == "__main__":
    asyncio.run(main())
