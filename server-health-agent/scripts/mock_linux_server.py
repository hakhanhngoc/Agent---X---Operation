"""Mock SSH server giả lập 1 Linux server — dùng để test Server Health Check Agent
ngay trên máy Windows mà không cần Docker/WSL/VM.

Cách dùng:
    python scripts/mock_linux_server.py                       # HEALTHY profile, port 2222
    python scripts/mock_linux_server.py --profile critical    # CRITICAL profile
    python scripts/mock_linux_server.py --port 2223           # cổng khác

Auth mặc định:
    username: monitor
    password: agentx-test
    (có thể override qua --user / --password)

Host key tự sinh ở .mock_ssh_host_key lần đầu chạy (gitignore).

Đăng ký vào CMDB:
    - IP: 127.0.0.1
    - Hostname: mock-linux-01
    - SSH port: 2222 (giá trị --port)
    - SSH username: monitor
    - SSH auth: PASSWORD
    - SSH password: agentx-test
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

import asyncssh

# Cho phép import test fixtures khi chạy script trực tiếp
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from server_agent.collector.commands import ALL_COMMANDS  # noqa: E402
from tests.fixtures.mock_ssh_outputs import (  # noqa: E402
    CRITICAL_SERVER,
    HEALTHY_SERVER,
)

PROFILES = {
    "healthy": HEALTHY_SERVER,
    "critical": CRITICAL_SERVER,
}

# Map ngược: command string → mock output key
CMD_TO_KEY = {c.cmd: c.name for c in ALL_COMMANDS.values()}

HOST_KEY_PATH = ROOT / ".mock_ssh_host_key"


def ensure_host_key() -> str:
    if not HOST_KEY_PATH.exists():
        key = asyncssh.generate_private_key("ssh-rsa", key_size=2048)
        HOST_KEY_PATH.write_bytes(key.export_private_key())
        print(f"Generated SSH host key: {HOST_KEY_PATH}")
    return str(HOST_KEY_PATH)


class MockSSHServer(asyncssh.SSHServer):
    def __init__(self, expected_user: str, expected_password: str) -> None:
        self.expected_user = expected_user
        self.expected_password = expected_password

    def connection_made(self, conn: asyncssh.SSHServerConnection) -> None:
        peer = conn.get_extra_info("peername")
        print(f"[mock-ssh] connection from {peer}")

    def begin_auth(self, username: str) -> bool:
        # True = yêu cầu auth; False = cho phép qua không cần auth
        return True

    def password_auth_supported(self) -> bool:
        return True

    def validate_password(self, username: str, password: str) -> bool:
        ok = username == self.expected_user and password == self.expected_password
        if not ok:
            print(f"[mock-ssh] auth failed for user={username!r}")
        return ok

    # Public-key auth: chấp nhận mọi key (vì mock) — đặt False để force password.
    def public_key_auth_supported(self) -> bool:
        return False


def make_command_handler(profile: dict[str, str]):
    """Trả handler tương ứng với 1 profile (HEALTHY hoặc CRITICAL)."""

    async def handle(process: asyncssh.SSHServerProcess) -> None:
        cmd = (process.command or "").strip()
        # Khớp command bằng exact match trước
        key = CMD_TO_KEY.get(cmd)
        if key is None:
            # Một số command có thể bị strip khác — match theo substring khoá
            for c_str, k in CMD_TO_KEY.items():
                if cmd == c_str.strip():
                    key = k
                    break

        if key is not None:
            output = profile.get(key, "")
            process.stdout.write(output)
            if not output.endswith("\n") and output:
                process.stdout.write("\n")
            process.exit(0)
            return

        # Một số agent có thể test bằng `echo`, `whoami`, `uname` ad-hoc
        if cmd.startswith("echo "):
            process.stdout.write(cmd[5:] + "\n")
            process.exit(0)
            return
        if cmd in ("uname -a", "uname -r", "whoami", "hostname"):
            mock = {
                "uname -a": "Linux mock-linux-01 5.15.0-91-generic #101 SMP x86_64 GNU/Linux\n",
                "uname -r": "5.15.0-91-generic\n",
                "whoami": "monitor\n",
                "hostname": "mock-linux-01\n",
            }
            process.stdout.write(mock[cmd])
            process.exit(0)
            return

        # Unknown command — báo lỗi nhẹ, không crash
        process.stderr.write(f"mock-linux: command not recognized: {cmd}\n")
        process.exit(127)

    return handle


async def serve(args: argparse.Namespace) -> None:
    profile = PROFILES[args.profile]
    handler = make_command_handler(profile)
    host_key = ensure_host_key()

    await asyncssh.create_server(
        lambda: MockSSHServer(args.user, args.password),
        host=args.host,
        port=args.port,
        server_host_keys=[host_key],
        process_factory=handler,
    )

    print(
        f"\n[mock-ssh] listening on {args.host}:{args.port} "
        f"(profile={args.profile}, user={args.user})\n"
        f"           password = {args.password!r}\n"
        f"           Press Ctrl+C to stop.\n"
    )
    await asyncio.Future()


def main() -> None:
    p = argparse.ArgumentParser(description="Mock Linux SSH server for Server Health Check Agent")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=2222)
    p.add_argument("--user", default="monitor")
    p.add_argument("--password", default="agentx-test")
    p.add_argument("--profile", choices=list(PROFILES.keys()), default="healthy")
    args = p.parse_args()

    try:
        asyncio.run(serve(args))
    except (KeyboardInterrupt, SystemExit):
        print("\n[mock-ssh] stopped")


if __name__ == "__main__":
    main()
