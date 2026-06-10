"""CLI — `redis-agent serve` / `version`."""

from __future__ import annotations

import os

import typer

app = typer.Typer(help="Redis Health Check Agent")


@app.command()
def serve(
    host: str = typer.Option("0.0.0.0", help="Bind host"),
    port: int = typer.Option(8005, help="Bind port"),
    reload: bool = typer.Option(False, help="Auto-reload (dev)"),
) -> None:
    """Chạy HTTP service FastAPI + uvicorn."""
    import uvicorn

    os.environ.setdefault("AGENT_HOST", host)
    os.environ.setdefault("AGENT_PORT", str(port))
    uvicorn.run("redis_agent.api:app", host=host, port=port, reload=reload)


@app.command()
def version() -> None:
    """In version."""
    from . import __version__

    typer.echo(f"redis-agent {__version__}")


def main() -> None:
    app()


if __name__ == "__main__":
    main()
