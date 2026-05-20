"""CLI entry point — `server-agent check` / `check-batch`."""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

import structlog
import typer
from dotenv import load_dotenv
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from .agent.graph import ServerAgent
from .models.input import ServerInput
from .models.output import ServerHealthReport

app = typer.Typer(help="Server Health Check Agent — Telco AIOps")
console = Console()

# Load .env tự động
load_dotenv()

# Structured logging
structlog.configure(
    processors=[
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.add_log_level,
        structlog.processors.JSONRenderer(),
    ],
)


STATUS_ICON = {
    "HEALTHY": "✅",
    "WARNING": "🟡",
    "CRITICAL": "🔴",
    "UNREACHABLE": "⚫",
}


def _print_report(report: ServerHealthReport, fmt: str) -> None:
    if fmt == "json":
        console.print_json(report.model_dump_json())
        return

    # Table format
    icon = STATUS_ICON.get(report.overall_status, "❓")
    header = (
        f"{icon}  [bold]{report.hostname or report.server_ip}[/bold] "
        f"({report.server_ip}) — [bold]{report.overall_status}[/bold] "
        f"score=[bold]{report.health_score}/100[/bold] "
        f"({report.check_duration_seconds:.1f}s)"
    )
    console.print(Panel(header, expand=False))

    if report.llm_analysis_summary:
        console.print(Panel(report.llm_analysis_summary, title="LLM Analysis", expand=False))

    if report.issues:
        t = Table(title="Issues", show_lines=False)
        t.add_column("Severity", style="bold")
        t.add_column("Category")
        t.add_column("Title")
        t.add_column("Value")
        for i in report.issues:
            color = {"CRITICAL": "red", "WARNING": "yellow", "INFO": "cyan"}.get(i.severity, "white")
            t.add_row(f"[{color}]{i.severity}[/{color}]", i.category, i.title, i.metric_value)
        console.print(t)

    if report.recommendations:
        t = Table(title="Recommendations", show_lines=True)
        t.add_column("#", width=3)
        t.add_column("Approve")
        t.add_column("Action")
        t.add_column("Reason")
        for r in report.recommendations:
            t.add_row(
                str(r.priority),
                r.requires_approval_level,
                r.action,
                r.reason,
            )
        console.print(t)

    if report.collection_errors:
        console.print(Panel("\n".join(report.collection_errors), title="Collection errors", style="yellow"))


@app.command()
def check(
    ip: str = typer.Option(..., help="IP của server"),
    user: str = typer.Option(..., help="SSH username"),
    password: str = typer.Option(None, help="SSH password (hoặc dùng --key)"),
    key: str = typer.Option(None, help="SSH private key path"),
    port: int = typer.Option(22, help="SSH port"),
    hostname: str | None = typer.Option(None, help="Tên hiển thị"),
    fmt: str = typer.Option("table", "--format", "-f", help="table|json"),
) -> None:
    """Check sức khỏe 1 server."""
    server = ServerInput(
        ip=ip,
        username=user,
        password=password,
        ssh_key_path=key,
        ssh_port=port,
        hostname=hostname,
    )
    report = asyncio.run(ServerAgent().check(server))
    _print_report(report, fmt)
    if report.overall_status == "CRITICAL":
        sys.exit(2)
    if report.overall_status in {"WARNING", "UNREACHABLE"}:
        sys.exit(1)


@app.command("check-batch")
def check_batch(
    input_path: Path = typer.Option(..., "--input", "-i", help="JSON file với array of ServerInput"),
    output_path: Path | None = typer.Option(None, "--output", "-o", help="Output JSON report"),
    fmt: str = typer.Option("table", "--format", "-f", help="table|json"),
) -> None:
    """Check nhiều server song song. Input là JSON array của ServerInput."""
    if not input_path.exists():
        console.print(f"[red]Không tìm thấy file: {input_path}[/red]")
        raise typer.Exit(2)

    raw_items = json.loads(input_path.read_text(encoding="utf-8"))
    servers = [ServerInput(**item) for item in raw_items]

    reports = asyncio.run(ServerAgent().check_multiple(servers))

    if output_path:
        output_path.write_text(
            json.dumps([r.model_dump(mode="json") for r in reports], ensure_ascii=False, indent=2, default=str),
            encoding="utf-8",
        )
        console.print(f"[green]Đã ghi {len(reports)} report → {output_path}[/green]")

    if fmt == "json":
        console.print_json(json.dumps([r.model_dump(mode="json") for r in reports], default=str))
    else:
        for r in reports:
            _print_report(r, "table")

    if any(r.overall_status == "CRITICAL" for r in reports):
        sys.exit(2)
    if any(r.overall_status in {"WARNING", "UNREACHABLE"} for r in reports):
        sys.exit(1)


@app.command()
def serve(
    host: str = typer.Option("0.0.0.0", help="Bind host"),
    port: int = typer.Option(8001, help="Bind port"),
    reload: bool = typer.Option(False, help="Auto-reload code changes (dev only)"),
) -> None:
    """Chạy HTTP service (FastAPI + uvicorn) — wrapper qua REST."""
    import uvicorn

    os.environ.setdefault("AGENT_HOST", host)
    os.environ.setdefault("AGENT_PORT", str(port))
    uvicorn.run("server_agent.api:app", host=host, port=port, reload=reload)


def main() -> None:
    app()


if __name__ == "__main__":
    main()
