"""CLI — `app-agent serve`."""

from __future__ import annotations

import os

import typer

app = typer.Typer(help="Application Health Check Agent")


@app.command()
def serve(
    host: str = typer.Option("0.0.0.0", help="Bind host"),
    port: int = typer.Option(8003, help="Bind port"),
    reload: bool = typer.Option(False, help="Auto-reload (dev)"),
) -> None:
    """Chạy HTTP service FastAPI + uvicorn."""
    import uvicorn

    os.environ.setdefault("AGENT_HOST", host)
    os.environ.setdefault("AGENT_PORT", str(port))
    uvicorn.run("app_agent.api:app", host=host, port=port, reload=reload)


@app.command()
def version() -> None:
    """In version."""
    from . import __version__

    typer.echo(f"app-agent {__version__}")


def main() -> None:
    app()


if __name__ == "__main__":
    main()
