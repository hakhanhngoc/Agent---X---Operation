# Server Health Check Agent

Agent đầu tiên trong hệ sinh thái multi-agent vận hành CNTT cho môi trường Telco. SSH song song nhiều server, thu thập toàn bộ metrics (CPU/RAM/Disk/Network/Process), phân tích threshold + trend 10 ngày, dùng Claude LLM tổng hợp và đề xuất xử lý (Human-in-the-loop — agent chỉ đề xuất, không tự hành động).

## Quick start

```bash
cd server-health-agent
python -m venv .venv && source .venv/bin/activate   # Linux/macOS
# hoặc: .venv\Scripts\activate                       # Windows

pip install -e .[dev]
cp .env.example .env
# Sửa ANTHROPIC_API_KEY trong .env

# Check 1 server
server-agent check --ip 10.1.1.100 --user monitor --key ~/.ssh/id_rsa

# Check batch từ file JSON
server-agent check-batch --input servers.json --output report.json
```

## Python API

```python
import asyncio
from server_agent import ServerAgent
from server_agent.models import ServerInput

async def main():
    agent = ServerAgent()
    report = await agent.check(ServerInput(
        ip="10.1.1.100",
        os_type="linux",
        username="monitor",
        ssh_key_path="/home/user/.ssh/id_rsa",
        hostname="app-server-01",
    ))
    print(report.model_dump_json(indent=2))

asyncio.run(main())
```

## Cấu trúc

```
src/server_agent/
├── collector/   # SSH + commands + parser + collector (asyncio.gather)
├── analyzer/    # thresholds + trend (10 ngày) + analyzer
├── agent/       # LangGraph state + graph + prompts
└── models/      # Pydantic input/metrics/output
```

## Testing

```bash
pytest                          # All tests
pytest tests/unit -v            # Unit tests (parser, threshold, trend)
pytest tests/integration -v     # End-to-end với mock SSH
```

Mock data: [tests/fixtures/mock_ssh_outputs.py](tests/fixtures/mock_ssh_outputs.py) — không cần server thật.

## Spec gốc

Xem `docs/server_health_agent_spec.md` ở root repo cho đặc tả đầy đủ.
