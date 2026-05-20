# Database Health Check Agent

Agent thứ 2 trong hệ sinh thái Telco AIOps. Kiểm tra sức khỏe **toàn cluster** (không chỉ từng node) cho 4 DB type × nhiều topology.

## Topology được hỗ trợ (pilot)

| DB | Topology | Status |
|---|---|---|
| PostgreSQL | Standalone, Streaming Replication, Patroni (detect) | ✅ Implemented |
| MySQL | Standalone, Master-Slave, Group Replication (detect) | ✅ Implemented |
| MariaDB | Standalone, Master-Slave, Galera | ✅ Implemented |
| Oracle | Standalone, RAC, Data Guard | 🟡 Skeleton (cần `oracledb`) |

## Ba kênh dữ liệu song song

1. **DB queries** — qua driver async (`asyncpg`, `aiomysql`)
2. **SSH log analysis** — `asyncssh` (planned, hiện stub)
3. **Server OS health** — gọi HTTP tới `server-health-agent` (port 8001)

## Quick start

```bash
cd database-health-agent
python -m venv .venv && .\.venv\Scripts\Activate.ps1   # Windows
pip install -e .

cp .env.example .env   # đã có sẵn .env trỏ stu-platform
db-agent serve         # uvicorn :8002
```

Smoke test với local Postgres (port 5433):
```bash
curl -X POST http://127.0.0.1:8002/check -H "Content-Type: application/json" -d @examples/check_pg_standalone.json
```

## Architecture

```
                                          ┌──────────────────────┐
                                          │  Server Health Agent │
                                          │      (port 8001)     │
                                          └─────────▲────────────┘
                                                    │ HTTP
┌─────────────────┐    POST /check     ┌────────────┴──────────┐
│  Backend (8083) │ ──────────────────▶│  Database Agent       │
│                 │                    │     (port 8002)       │
└─────────────────┘                    │                       │
                                       │  LangGraph:           │
                                       │  detect_topology      │
                                       │  → collect_all (par)  │
                                       │  → analyze_per_node   │
                                       │  → analyze_topology   │
                                       │  → analyze_cluster    │
                                       │  → llm_reasoning      │
                                       │  → build_report       │
                                       └──┬────────┬───────────┘
                                          │        │
                              asyncpg/aiomysql   asyncssh (log)
                                          ▼        ▼
                                  ┌──────────────────┐
                                  │  DB Cluster      │
                                  │  (N nodes)       │
                                  └──────────────────┘
```
