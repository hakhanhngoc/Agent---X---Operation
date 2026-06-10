"""Probe package — registry + orchestrator.

Mỗi profile là 1 module dưới `probes/` với function `async run(ctx, http_client) ->
ProbeOutput`. `runner.run_check()` dispatch theo profile + chạy các extras.
"""

from .runner import run_check  # noqa: F401
