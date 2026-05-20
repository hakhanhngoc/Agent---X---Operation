"""Async SSH wrapper trên asyncssh — retry, timeout, parallel exec."""

from __future__ import annotations

import asyncio
import os
import time
from dataclasses import dataclass

import asyncssh
import structlog

from ..models.input import ServerInput

log = structlog.get_logger(__name__)


@dataclass
class CommandResult:
    command: str
    stdout: str
    stderr: str
    exit_code: int
    duration_ms: float


class SSHConnectError(Exception):
    pass


class AsyncSSHClient:
    """SSH client wrap asyncssh — context manager, retry connect, parallel exec.

    Auth ưu tiên ssh_key_path > password.
    """

    def __init__(
        self,
        server: ServerInput,
        connect_timeout: float | None = None,
        command_timeout: float | None = None,
        connect_retries: int = 3,
    ) -> None:
        self.server = server
        self.connect_timeout = connect_timeout if connect_timeout is not None else float(
            os.getenv("SSH_CONNECT_TIMEOUT", "10")
        )
        self.command_timeout = command_timeout if command_timeout is not None else float(
            os.getenv("SSH_COMMAND_TIMEOUT", "30")
        )
        self.connect_retries = connect_retries
        self._conn: asyncssh.SSHClientConnection | None = None

    async def __aenter__(self) -> "AsyncSSHClient":
        await self.connect()
        return self

    async def __aexit__(self, *args) -> None:
        await self.disconnect()

    async def connect(self) -> None:
        """Mở connection với exponential backoff retry."""
        last_err: Exception | None = None
        for attempt in range(1, self.connect_retries + 1):
            try:
                kwargs: dict = {
                    "host": self.server.ip,
                    "port": self.server.ssh_port,
                    "username": self.server.username,
                    "known_hosts": None,  # disable host key check — telco env tự quản lý
                    "connect_timeout": self.connect_timeout,
                }
                if self.server.ssh_key_path:
                    kwargs["client_keys"] = [self.server.ssh_key_path]
                elif self.server.password:
                    kwargs["password"] = self.server.password
                self._conn = await asyncssh.connect(**kwargs)
                log.debug("ssh_connected", server_ip=self.server.ip, attempt=attempt)
                return
            except (asyncssh.Error, OSError, asyncio.TimeoutError) as e:
                last_err = e
                log.warning(
                    "ssh_connect_failed",
                    server_ip=self.server.ip,
                    attempt=attempt,
                    error=str(e),
                )
                if attempt < self.connect_retries:
                    await asyncio.sleep(2 ** (attempt - 1))
        raise SSHConnectError(f"Không kết nối được {self.server.ip}: {last_err}")

    async def disconnect(self) -> None:
        if self._conn is not None:
            self._conn.close()
            try:
                await self._conn.wait_closed()
            except Exception:
                pass
            self._conn = None

    async def run_command(self, cmd: str, timeout: float | None = None) -> CommandResult:
        if self._conn is None:
            raise SSHConnectError("SSH chưa connect — gọi connect() trước")
        t0 = time.perf_counter()
        try:
            proc = await asyncio.wait_for(
                self._conn.run(cmd, check=False),
                timeout=timeout if timeout is not None else self.command_timeout,
            )
            return CommandResult(
                command=cmd,
                stdout=proc.stdout if isinstance(proc.stdout, str) else proc.stdout.decode("utf-8", "replace"),
                stderr=proc.stderr if isinstance(proc.stderr, str) else proc.stderr.decode("utf-8", "replace"),
                exit_code=proc.exit_status if proc.exit_status is not None else -1,
                duration_ms=(time.perf_counter() - t0) * 1000.0,
            )
        except asyncio.TimeoutError:
            return CommandResult(
                command=cmd,
                stdout="",
                stderr=f"timeout sau {timeout or self.command_timeout}s",
                exit_code=-1,
                duration_ms=(time.perf_counter() - t0) * 1000.0,
            )
        except asyncssh.Error as e:
            return CommandResult(
                command=cmd,
                stdout="",
                stderr=str(e),
                exit_code=-1,
                duration_ms=(time.perf_counter() - t0) * 1000.0,
            )

    async def run_commands_parallel(
        self, cmds: list[str], timeout: float | None = None
    ) -> list[CommandResult]:
        """Chạy nhiều lệnh song song trên 1 connection (asyncssh multiplexing)."""
        results = await asyncio.gather(
            *[self.run_command(c, timeout=timeout) for c in cmds],
            return_exceptions=False,
        )
        return list(results)
