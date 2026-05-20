"""CLI entry — `db-agent serve` / `db-agent check ...`.

Pilot: chỉ có `serve` để chạy FastAPI; `check` cần JSON input file.
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

import structlog
import typer
from dotenv import load_dotenv
from rich.console import Console

from .agent.graph import DatabaseClusterAgent
from .api import run as run_api
from .models.input import DatabaseClusterInput

load_dotenv()
log = structlog.get_logger(__name__)
app = typer.Typer(help="Database Health Check Agent CLI")
console = Console()


@app.command("serve")
def serve() -> None:
    """Khởi động HTTP service ở :8002."""
    run_api()


@app.command("check")
def check(
    config: Path = typer.Argument(..., help="JSON file mô tả DatabaseClusterInput"),
    output: Path | None = typer.Option(None, "--output", "-o", help="Lưu report JSON vào file"),
) -> None:
    """Chạy 1 lần check cluster từ JSON config, in/lưu report."""
    if not config.exists():
        console.print(f"[red]Không tìm thấy file: {config}[/red]")
        sys.exit(1)

    payload = json.loads(config.read_text(encoding="utf-8"))
    ci = DatabaseClusterInput(**payload)

    agent = DatabaseClusterAgent()
    report = asyncio.run(agent.check(ci))

    text = report.model_dump_json(indent=2)
    if output:
        output.write_text(text, encoding="utf-8")
        console.print(f"[green]Đã lưu report → {output}[/green]")
    else:
        console.print_json(text)


if __name__ == "__main__":
    app()
