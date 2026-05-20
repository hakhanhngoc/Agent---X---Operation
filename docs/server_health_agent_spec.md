# Server Health Check Agent — Telco AIOps
> Tài liệu đặc tả kỹ thuật chi tiết cho Claude Code

---

## 1. Tổng quan dự án

### 1.1 Bối cảnh
Hệ thống này là **Agent đầu tiên** trong một hệ sinh thái multi-agent vận hành CNTT cho môi trường Telco. Mục tiêu dài hạn là xây dựng các agent riêng lẻ (Server, Database, Application, Kafka, Redis, OpenStack...) rồi tích hợp vào một **Orchestration Agent** tổng thể. Agent này giải quyết bài toán: thay vì kỹ sư vận hành phải SSH thủ công vào từng server để kiểm tra, agent sẽ tự động thu thập, phân tích và đưa ra đánh giá sức khỏe kèm đề xuất xử lý.

### 1.2 Phạm vi Phase 1 (tài liệu này)
Xây dựng **Server Health Check Agent** độc lập, có khả năng:
- Kết nối SSH vào một hoặc nhiều server **song song**
- Thu thập toàn bộ metrics sức khỏe hệ thống
- Phân tích dữ liệu lịch sử (10 ngày) và trạng thái hiện tại
- Sử dụng Claude API để tổng hợp, phân tích nguyên nhân và đề xuất xử lý
- Trả về báo cáo có cấu trúc rõ ràng cho con người phê duyệt (Human-in-the-loop)

### 1.3 Nguyên tắc thiết kế
- **Agent chỉ đề xuất, không tự hành động** — mọi hành động cần human approve
- **Parallel-first** — thiết kế mọi I/O đều async/parallel từ đầu
- **Extensible** — code phải dễ tích hợp vào Orchestrator sau này
- **Explainable** — mọi đề xuất phải có evidence cụ thể, không chỉ kết luận

---

## 2. Input / Output

### 2.1 Input
```python
class ServerInput(BaseModel):
    ip: str                          # IP của server
    os_type: str                     # "linux" | "windows" (Phase 1 focus: linux)
    username: str                    # SSH username
    password: str | None = None      # SSH password (hoặc dùng key)
    ssh_key_path: str | None = None  # Path đến private key (ưu tiên hơn password)
    ssh_port: int = 22               # SSH port, default 22
    hostname: str | None = None      # Tên server (hiển thị trong báo cáo)
    
    # Dữ liệu lịch sử (optional) — nếu có sẵn từ Prometheus/Zabbix/Grafana
    historical_metrics: HistoricalMetrics | None = None
```

```python
class HistoricalMetrics(BaseModel):
    # Mỗi list là danh sách (timestamp, value) trong 10 ngày gần nhất
    cpu_usage: list[tuple[datetime, float]] | None = None
    ram_usage: list[tuple[datetime, float]] | None = None
    disk_iops: list[tuple[datetime, float]] | None = None
    disk_usage: dict[str, list[tuple[datetime, float]]] | None = None  # key = mount point
    network_in: list[tuple[datetime, float]] | None = None
    network_out: list[tuple[datetime, float]] | None = None
```

### 2.2 Output
```python
class ServerHealthReport(BaseModel):
    # Metadata
    server_ip: str
    hostname: str | None
    check_timestamp: datetime
    check_duration_seconds: float
    
    # Kết quả tổng thể
    overall_status: Literal["HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"]
    health_score: int                # 0-100, do LLM tính toán có giải thích
    
    # Chi tiết vấn đề
    issues: list[Issue]              # Danh sách vấn đề phát hiện được
    
    # Metrics thực tế thu thập được
    current_metrics: CurrentMetrics
    
    # Phân tích trend
    trend_analysis: TrendAnalysis | None
    
    # Đề xuất xử lý (Human-in-the-loop)
    recommendations: list[Recommendation]
    
    # Raw LLM analysis
    llm_analysis_summary: str        # Phân tích tự nhiên bằng tiếng Việt
    
    # Lỗi thu thập (nếu có)
    collection_errors: list[str]
```

```python
class Issue(BaseModel):
    severity: Literal["CRITICAL", "WARNING", "INFO"]
    category: str                    # "CPU", "RAM", "DISK", "NETWORK", "PROCESS", "SYSTEM"
    title: str                       # Tóm tắt ngắn
    detail: str                      # Mô tả chi tiết
    metric_value: str                # Giá trị thực tế: "94.2%"
    threshold: str                   # Ngưỡng: ">85%"
    evidence: list[str]              # Dữ liệu cụ thể làm bằng chứng

class Recommendation(BaseModel):
    priority: int                    # 1 = cao nhất
    action: str                      # Hành động cụ thể cần làm
    reason: str                      # Tại sao cần làm
    risk_if_done: str               # Rủi ro nếu thực hiện
    risk_if_not_done: str           # Rủi ro nếu không thực hiện
    rollback_plan: str              # Cách rollback nếu sai
    requires_approval_level: str    # "L1" | "L2" | "L3"
    commands: list[str]             # Lệnh cụ thể (nếu có)
```

---

## 3. Metrics cần thu thập

### 3.1 CPU
| Metric | Lệnh Linux | Ngưỡng Warning | Ngưỡng Critical |
|--------|-----------|----------------|-----------------|
| `cpu_usage_percent` | `top -bn1` hoặc `/proc/stat` | >80% | >90% |
| `cpu_load_avg_1m` | `cat /proc/loadavg` | >num_cores | >num_cores*1.5 |
| `cpu_load_avg_5m` | `cat /proc/loadavg` | >num_cores | >num_cores*1.5 |
| `cpu_load_avg_15m` | `cat /proc/loadavg` | >num_cores*0.8 | >num_cores |
| `cpu_iowait_percent` | `iostat -c 1 2` | >20% | >40% |
| `cpu_steal_percent` | `iostat -c 1 2` | >5% | >10% |
| `num_cpu_cores` | `nproc` | — | — |
| `top_cpu_processes` | `ps aux --sort=-%cpu \| head -6` | — | — |

### 3.2 RAM & Swap
| Metric | Lệnh Linux | Ngưỡng Warning | Ngưỡng Critical |
|--------|-----------|----------------|-----------------|
| `ram_total_mb` | `free -m` | — | — |
| `ram_used_mb` | `free -m` | — | — |
| `ram_used_percent` | Tính từ free | >85% | >95% |
| `ram_available_mb` | `free -m` (available column) | <1024MB | <256MB |
| `ram_cached_mb` | `free -m` | — | — |
| `swap_total_mb` | `free -m` | — | — |
| `swap_used_mb` | `free -m` | — | — |
| `swap_used_percent` | Tính từ free | >50% | >80% |
| `oom_kill_count` | `dmesg \| grep -c "Out of memory"` | >0 | >3 |
| `top_ram_processes` | `ps aux --sort=-%mem \| head -6` | — | — |

### 3.3 Disk
| Metric | Lệnh Linux | Ngưỡng Warning | Ngưỡng Critical |
|--------|-----------|----------------|-----------------|
| `disk_partitions` | `df -h` (tất cả partition) | — | — |
| `disk_used_percent` (mỗi partition) | `df -h` | >80% | >90% |
| `inode_used_percent` (mỗi partition) | `df -i` | >80% | >90% |
| `disk_read_iops` | `iostat -dx 1 3` | Baseline | Baseline*3 |
| `disk_write_iops` | `iostat -dx 1 3` | Baseline | Baseline*3 |
| `disk_read_mbps` | `iostat -dx 1 3` | — | — |
| `disk_write_mbps` | `iostat -dx 1 3` | — | — |
| `disk_io_await_ms` | `iostat -dx 1 3` (await column) | >20ms | >100ms |
| `disk_io_util_percent` | `iostat -dx 1 3` (%util column) | >70% | >90% |

### 3.4 Network
| Metric | Lệnh Linux | Ngưỡng Warning | Ngưỡng Critical |
|--------|-----------|----------------|-----------------|
| `net_interfaces` | `ip -s link` | — | — |
| `net_rx_mbps` (mỗi interface) | Đọc `/proc/net/dev` 2 lần cách 1s | — | — |
| `net_tx_mbps` (mỗi interface) | Đọc `/proc/net/dev` 2 lần cách 1s | — | — |
| `net_rx_errors` | `/proc/net/dev` | >0 | >100 |
| `net_tx_errors` | `/proc/net/dev` | >0 | >100 |
| `net_rx_drops` | `/proc/net/dev` | >0 | >100 |
| `established_connections` | `ss -s` | Baseline | Baseline*3 |
| `time_wait_connections` | `ss -s` | >1000 | >5000 |
| `close_wait_connections` | `ss -s` | >100 | >500 |

### 3.5 System & Process
| Metric | Lệnh Linux | Ngưỡng |
|--------|-----------|--------|
| `uptime_seconds` | `cat /proc/uptime` | Reboot bất thường |
| `last_reboot_time` | `who -b` | — |
| `zombie_process_count` | `ps aux \| awk '{print $8}' \| grep -c Z` | >0 Warning |
| `total_processes` | `ps aux \| wc -l` | Tăng đột biến |
| `open_file_descriptors` | `lsof \| wc -l` | >80% system limit |
| `fd_limit` | `ulimit -n` | — |
| `failed_systemd_services` | `systemctl --failed --no-pager` | Bất kỳ |
| `system_clock_offset_sec` | `chronyc tracking` hoặc `ntpq -p` | >1s |
| `kernel_version` | `uname -r` | — |
| `os_info` | `cat /etc/os-release` | — |
| `last_10_syslog` | `journalctl -n 20 --no-pager -p err` | — |

---

## 4. Cấu trúc thư mục dự án

```
server-health-agent/
├── README.md
├── pyproject.toml               # Dependencies (dùng uv hoặc poetry)
├── .env.example                 # Template biến môi trường
├── .env                         # Biến môi trường thực (gitignore)
│
├── src/
│   └── server_agent/
│       ├── __init__.py
│       │
│       ├── collector/           # Layer thu thập dữ liệu
│       │   ├── __init__.py
│       │   ├── ssh_client.py    # Async SSH wrapper (asyncssh)
│       │   ├── commands.py      # Tất cả lệnh Linux cần chạy
│       │   ├── parser.py        # Parse output của từng lệnh thành dict
│       │   └── collector.py     # Orchestrate việc collect song song
│       │
│       ├── analyzer/            # Layer phân tích
│       │   ├── __init__.py
│       │   ├── thresholds.py    # Định nghĩa ngưỡng cảnh báo
│       │   ├── trend.py         # Phân tích xu hướng 10 ngày
│       │   └── analyzer.py      # So sánh metrics với ngưỡng, tạo issues list
│       │
│       ├── agent/               # Layer LangGraph agent + LLM
│       │   ├── __init__.py
│       │   ├── state.py         # AgentState definition cho LangGraph
│       │   ├── tools.py         # Tools mà agent có thể dùng
│       │   ├── prompts.py       # Tất cả prompt templates
│       │   └── graph.py         # LangGraph graph definition
│       │
│       ├── models/              # Pydantic models
│       │   ├── __init__.py
│       │   ├── input.py         # ServerInput, HistoricalMetrics
│       │   ├── metrics.py       # CurrentMetrics, tất cả metric models
│       │   └── output.py        # ServerHealthReport, Issue, Recommendation
│       │
│       └── main.py              # Entry point, CLI interface
│
├── tests/
│   ├── unit/
│   │   ├── test_parser.py
│   │   ├── test_analyzer.py
│   │   └── test_thresholds.py
│   ├── integration/
│   │   └── test_ssh_collector.py
│   └── fixtures/
│       └── mock_ssh_outputs.py  # Mock data để test không cần server thật
│
└── examples/
    ├── single_server.py         # Ví dụ check 1 server
    ├── multi_server.py          # Ví dụ check nhiều server song song
    └── with_history.py          # Ví dụ khi có dữ liệu lịch sử
```

---

## 5. Stack công nghệ chi tiết

### 5.1 Dependencies chính

```toml
# pyproject.toml

[project]
name = "server-health-agent"
version = "0.1.0"
requires-python = ">=3.11"

dependencies = [
    # Core
    "pydantic>=2.7",              # Data validation & models
    "python-dotenv>=1.0",         # Load .env
    
    # Async SSH
    "asyncssh>=2.14",             # Async SSH client (thay paramiko)
    
    # Agent Framework
    "langgraph>=0.2",             # Graph-based agent framework
    "langchain-anthropic>=0.2",   # Claude integration cho LangChain/LangGraph
    
    # LLM
    "anthropic>=0.30",            # Anthropic Claude API SDK
    
    # Async utilities  
    "anyio>=4.4",                 # Async compatibility layer
    
    # Data processing
    "numpy>=1.26",                # Tính toán trend/statistics
    "pandas>=2.2",                # Xử lý time-series data lịch sử
    
    # HTTP (gọi Prometheus/Zabbix API nếu có)
    "httpx>=0.27",                # Async HTTP client
    
    # Logging
    "structlog>=24.2",            # Structured logging
    
    # CLI
    "typer>=0.12",                # CLI interface đẹp
    "rich>=13.7",                 # Pretty terminal output
]

[project.optional-dependencies]
dev = [
    "pytest>=8.2",
    "pytest-asyncio>=0.23",
    "pytest-mock>=3.14",
    "ruff>=0.4",                  # Linting + formatting
    "mypy>=1.10",                 # Type checking
]
```

### 5.2 Biến môi trường (.env)

```bash
# .env.example

# Claude API
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-20250514

# LangSmith (optional, để debug/trace agent)
LANGCHAIN_TRACING_V2=true
LANGCHAIN_API_KEY=ls__...
LANGCHAIN_PROJECT=server-health-agent

# SSH defaults
SSH_CONNECT_TIMEOUT=10           # Timeout kết nối SSH (giây)
SSH_COMMAND_TIMEOUT=30           # Timeout mỗi lệnh (giây)
SSH_MAX_CONCURRENT=20            # Số server SSH song song tối đa

# Thresholds override (optional)
CPU_WARNING_THRESHOLD=80
CPU_CRITICAL_THRESHOLD=90
RAM_WARNING_THRESHOLD=85
RAM_CRITICAL_THRESHOLD=95
DISK_WARNING_THRESHOLD=80
DISK_CRITICAL_THRESHOLD=90
```

---

## 6. Chi tiết từng module

### 6.1 `collector/ssh_client.py`
- Wrap asyncssh để tạo connection pool
- Hỗ trợ cả password và SSH key authentication
- Retry logic: tự động retry 3 lần nếu lỗi kết nối
- Timeout riêng cho connect và command execution
- Context manager để đảm bảo connection được đóng đúng cách

```python
# Interface mong đợi
class AsyncSSHClient:
    async def connect(self) -> None: ...
    async def run_command(self, cmd: str) -> CommandResult: ...
    async def run_commands_parallel(self, cmds: list[str]) -> list[CommandResult]: ...
    async def disconnect(self) -> None: ...
    async def __aenter__(self): ...
    async def __aexit__(self, *args): ...

class CommandResult:
    command: str
    stdout: str
    stderr: str
    exit_code: int
    duration_ms: float
```

### 6.2 `collector/commands.py`
- Định nghĩa tất cả lệnh Linux dưới dạng constants
- Nhóm theo category (CPU_COMMANDS, RAM_COMMANDS, ...)
- Mỗi command có metadata: tên, lệnh, timeout riêng

```python
# Cấu trúc mong đợi
CPU_COMMANDS = {
    "cpu_stat": Command(
        name="cpu_stat",
        cmd="cat /proc/stat | head -1",
        timeout=5,
        parser="parse_cpu_stat",
    ),
    "load_avg": Command(
        name="load_avg", 
        cmd="cat /proc/loadavg",
        timeout=5,
        parser="parse_load_avg",
    ),
    # ...
}

# Tất cả commands gộp lại để chạy 1 lần
ALL_COMMANDS = {**CPU_COMMANDS, **RAM_COMMANDS, **DISK_COMMANDS, ...}
```

### 6.3 `collector/parser.py`
- Mỗi lệnh có 1 hàm parse riêng
- Input: raw string output từ SSH
- Output: typed dict hoặc Pydantic model
- Xử lý trường hợp lệnh không có output hoặc lỗi permission

```python
# Ví dụ
def parse_load_avg(output: str) -> LoadAvgMetrics:
    # "1.23 2.34 1.56 3/456 12345"
    parts = output.strip().split()
    return LoadAvgMetrics(
        load_1m=float(parts[0]),
        load_5m=float(parts[1]),
        load_15m=float(parts[2]),
    )
```

### 6.4 `collector/collector.py`
- Chạy **tất cả commands song song** trên 1 server qua 1 SSH connection
- Chạy **nhiều server song song** qua asyncio.gather
- Semaphore để giới hạn số connection đồng thời (tránh quá tải)
- Trả về raw metrics dict cho mỗi server

```python
# Interface mong đợi
class ServerCollector:
    async def collect_single(self, server: ServerInput) -> RawMetrics: ...
    async def collect_multiple(self, servers: list[ServerInput]) -> list[RawMetrics]: ...
```

**Luồng collect song song nhiều server:**
```python
# Dùng asyncio.gather với semaphore
sem = asyncio.Semaphore(SSH_MAX_CONCURRENT)  # tối đa 20 server cùng lúc

async def collect_with_limit(server):
    async with sem:
        return await collect_single(server)

results = await asyncio.gather(
    *[collect_with_limit(s) for s in servers],
    return_exceptions=True  # Không để 1 server lỗi dừng cả batch
)
```

### 6.5 `analyzer/thresholds.py`
- Config ngưỡng cảnh báo, có thể override qua env vars hoặc per-server
- Hàm check từng metric trả về `ThresholdResult(status, message)`

### 6.6 `analyzer/trend.py`
Phân tích dữ liệu lịch sử 10 ngày nếu được cung cấp:
- **Spike detection**: Có ngày nào vượt ngưỡng không? Tần suất?
- **Trend detection**: Đang tăng dần (linear regression slope)?
- **Pattern detection**: Có pattern theo giờ/ngày trong tuần không?
- **Projection**: Nếu trend tăng, bao giờ đạt ngưỡng critical?

```python
class TrendAnalyzer:
    def analyze_cpu(self, history: list[tuple[datetime, float]]) -> CpuTrend: ...
    def analyze_ram(self, history: list[tuple[datetime, float]]) -> RamTrend: ...
    def analyze_disk(self, history: list[tuple[datetime, float]], mount: str) -> DiskTrend: ...
    def detect_anomalies(self, history: list[tuple[datetime, float]]) -> list[Anomaly]: ...
```

### 6.7 `agent/state.py`
LangGraph AgentState — trạng thái được truyền qua các node:

```python
class AgentState(TypedDict):
    # Input
    server_input: ServerInput
    
    # Collected data
    raw_metrics: RawMetrics | None
    collection_errors: list[str]
    
    # Analysis
    threshold_issues: list[Issue]
    trend_analysis: TrendAnalysis | None
    
    # LLM output
    llm_analysis: str
    recommendations: list[Recommendation]
    health_score: int
    overall_status: str
    
    # Final
    report: ServerHealthReport | None
    
    # Control flow
    retry_count: int
    error: str | None
```

### 6.8 `agent/graph.py`
LangGraph graph với các nodes:

```
START
  │
  ▼
[collect_metrics]          # Chạy SSH collector
  │
  ├──(error)──► [handle_collection_error]──► END (UNREACHABLE)
  │
  ▼
[analyze_thresholds]       # So sánh với ngưỡng tĩnh
  │
  ▼
[analyze_trends]           # Phân tích lịch sử (nếu có data)
  │
  ▼
[llm_reasoning]            # Gọi Claude API để tổng hợp + đề xuất
  │
  ▼
[build_report]             # Tổng hợp thành ServerHealthReport
  │
  ▼
END
```

### 6.9 `agent/prompts.py`
System prompt và user prompt cho LLM:

**System prompt** phải bao gồm:
- Vai trò: chuyên gia vận hành hệ thống Telco
- Nguyên tắc: chỉ đề xuất, không tự hành động
- Format output: JSON structured
- Ngôn ngữ: tiếng Việt cho phần giải thích

**User prompt** phải truyền vào:
- Tất cả metrics hiện tại đã format gọn
- Danh sách issues đã phát hiện từ threshold check
- Trend analysis summary (nếu có)
- Yêu cầu output cụ thể

---

## 7. Xử lý lỗi & Edge Cases

| Tình huống | Xử lý |
|-----------|--------|
| SSH không kết nối được | Status = UNREACHABLE, ghi lỗi, không gọi LLM |
| Một lệnh bị timeout | Ghi warning, tiếp tục với metrics còn lại |
| Permission denied cho lệnh | Ghi warning, bỏ qua metric đó |
| Server là Windows | Báo lỗi rõ ràng "Windows not supported in Phase 1" |
| LLM API timeout | Retry 2 lần với exponential backoff |
| LLM trả về JSON không hợp lệ | Retry với prompt yêu cầu format lại |
| Không có dữ liệu lịch sử | Bỏ qua trend analysis, chỉ phân tích hiện tại |
| Server trong maintenance window | (Phase 2) Flag để bỏ qua alert |

---

## 8. Logging & Observability

### 8.1 Structured Logging với structlog
Mỗi log entry phải có:
- `timestamp`, `level`, `event`
- `server_ip`, `correlation_id` (để trace 1 request xuyên suốt)
- `duration_ms` cho các operation quan trọng

### 8.2 LangSmith Tracing
- Bật khi có `LANGCHAIN_TRACING_V2=true`
- Trace toàn bộ LangGraph execution: từng node, input/output
- Giúp debug prompt và phân tích token usage

---

## 9. Testing Strategy

### 9.1 Unit Tests
- Test từng `parser_*` function với mock SSH output
- Test threshold check logic
- Test trend analysis với mock historical data

### 9.2 Integration Tests
- Dùng `mock_ssh_outputs.py` để simulate SSH responses
- Test toàn bộ LangGraph flow với mock LLM response
- **Không cần server thật để chạy test**

### 9.3 Mock Data
Tạo file `tests/fixtures/mock_ssh_outputs.py` với output mẫu của các lệnh Linux cho nhiều scenario:
- Server bình thường
- Server CPU cao
- Server RAM cạn kiệt
- Server disk gần đầy
- Server không kết nối được

---

## 10. Ví dụ sử dụng

### 10.1 Check 1 server
```python
# examples/single_server.py
import asyncio
from server_agent import ServerAgent
from server_agent.models import ServerInput

async def main():
    agent = ServerAgent()
    
    result = await agent.check(ServerInput(
        ip="10.1.1.100",
        os_type="linux",
        username="monitor",
        ssh_key_path="/home/user/.ssh/id_rsa",
        hostname="app-server-01",
    ))
    
    print(result.model_dump_json(indent=2))

asyncio.run(main())
```

### 10.2 Check nhiều server song song
```python
# examples/multi_server.py
import asyncio
from server_agent import ServerAgent
from server_agent.models import ServerInput

SERVERS = [
    {"ip": "10.1.1.100", "hostname": "app-server-01"},
    {"ip": "10.1.1.101", "hostname": "app-server-02"},
    {"ip": "10.1.1.102", "hostname": "db-server-01"},
    # ... 50 servers
]

async def main():
    agent = ServerAgent()
    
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
    
    # Tất cả server được check song song, tối đa 20 cùng lúc
    results = await agent.check_multiple(server_inputs)
    
    for result in results:
        status_icon = {"HEALTHY": "✅", "WARNING": "🟡", "CRITICAL": "🔴", "UNREACHABLE": "⚫"}
        print(f"{status_icon[result.overall_status]} {result.hostname} ({result.server_ip}) — Score: {result.health_score}/100")

asyncio.run(main())
```

### 10.3 CLI usage
```bash
# Check 1 server
python -m server_agent check --ip 10.1.1.100 --user monitor --key ~/.ssh/id_rsa

# Check từ file danh sách servers (JSON/CSV)
python -m server_agent check-batch --input servers.json --output report.json

# Output dạng bảng đẹp trên terminal
python -m server_agent check --ip 10.1.1.100 --user monitor --key ~/.ssh/id_rsa --format table
```

---

## 11. Output mẫu

```
╔══════════════════════════════════════════════════════════╗
║          SERVER HEALTH REPORT                            ║
║          app-server-01 (10.1.1.100)                      ║
║          2025-05-20 14:32:11 | Thời gian check: 8.3s     ║
╠══════════════════════════════════════════════════════════╣
║  TRẠNG THÁI: 🔴 CRITICAL  |  HEALTH SCORE: 42/100        ║
╠══════════════════════════════════════════════════════════╣
║  VẤN ĐỀ PHÁT HIỆN                                        ║
║  ─────────────────────────────────────────────────────   ║
║  🔴 [CRITICAL] RAM sử dụng 94.2% (ngưỡng: >95%)          ║
║     Evidence: available=312MB, swap used=68%             ║
║     OOM killer đã kích hoạt 2 lần trong 24h qua          ║
║                                                          ║
║  🟡 [WARNING]  CPU load avg 15m = 7.8 (8-core server)    ║
║     Evidence: iowait=18%, top process: java(pid:1234)    ║
║                                                          ║
║  🟡 [WARNING]  Disk /data đã dùng 87.3%                  ║
║     Evidence: tốc độ tăng ~1.8GB/ngày                   ║
║     Dự kiến đầy sau: ~15 ngày                            ║
╠══════════════════════════════════════════════════════════╣
║  TREND 10 NGÀY                                           ║
║  ─────────────────────────────────────────────────────   ║
║  RAM: ↗ Tăng đều từ 71% → 94% — dấu hiệu memory leak    ║
║  CPU: → Ổn định avg 55%, spike ngày 18/5 lên 93% 3AM    ║
║  Disk: ↗ Tăng đều, pattern ổn định                       ║
╠══════════════════════════════════════════════════════════╣
║  ĐỀ XUẤT XỬ LÝ (cần human approve)                       ║
║  ─────────────────────────────────────────────────────   ║
║  [1] 🔴 L2 — Điều tra memory leak trên process java      ║
║      Lệnh: jmap -heap 1234 && jstat -gcutil 1234 5s 10   ║
║      Rủi ro nếu không làm: OOM crash trong vài giờ tới  ║
║                                                          ║
║  [2] 🟡 L1 — Lên kế hoạch mở rộng disk /data            ║
║      Không cần thực hiện ngay, deadline 2 tuần           ║
╚══════════════════════════════════════════════════════════╝
```

---

## 12. Roadmap mở rộng

### Phase 2 — Tích hợp Storage
- Redis cache: tránh SSH lại nếu vừa check trong N phút
- TimescaleDB: tự thu thập và lưu metrics lịch sử (không cần truyền vào)
- PostgreSQL: lưu audit log, feedback từ human

### Phase 3 — Tích hợp vào Orchestrator
Agent này sẽ được wrap thành 1 **Tool** của Orchestration Agent:
```python
# Orchestrator sẽ gọi như sau
server_agent_tool = Tool(
    name="check_server_health",
    description="Kiểm tra sức khỏe server theo IP. Trả về health report chi tiết.",
    func=server_agent.check,
    args_schema=ServerInput,
)
```

### Phase 4 — Các agent tiếp theo (cùng pattern)
- `DatabaseAgent` — MySQL/PostgreSQL/Oracle health check
- `KafkaAgent` — Broker, consumer lag, partition health
- `RedisAgent` — Memory, hit rate, slow log
- `OpenStackAgent` — Compute, network, storage health
- `ApplicationAgent` — Process, port, log error analysis

---

*Tài liệu này đủ để implement Phase 1 hoàn chỉnh. Mọi interface, model, và luồng xử lý đã được định nghĩa rõ ràng.*
