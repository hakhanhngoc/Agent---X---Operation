# Agent-X-Operation — IT Infrastructure Management Platform

Hệ thống quản lý hạ tầng CNTT doanh nghiệp — kết hợp **CMDB** (Configuration Management Database), **Monitoring Integration** và **Root Cause Analysis**. Mục tiêu: cho phép doanh nghiệp đăng ký, theo dõi, phân tích phụ thuộc và xử lý sự cố hạ tầng (server, database, ứng dụng, network, storage, license, SSL…) trên cùng một nền tảng.

## Trạng thái dự án

**Phase 0 — Setup & Architecture** (đang thực hiện). Pilot 2 tháng dự kiến deliver subset: Asset Inventory (Server/DB/Application) + Auth/RBAC + Dependency mapping cơ bản. Xem [docs/plan.md](docs/plan.md) để biết chi tiết.

## Tech Stack

**Backend**
- Java 21 + Spring Boot 3.3 (modular monolith — multi-module Maven)
- Spring Security (JWT access + refresh, MFA TOTP, RBAC tự xây)
- Spring Data JPA + Hibernate (JOINED inheritance cho CI hierarchy)
- Flyway (DB migration)
- Apache POI streaming (Excel import/export với rollback batch)
- SpringDoc OpenAPI 3
- Spring MessageSource (i18n backend)

**Frontend**
- React 18 + TypeScript + Vite
- TanStack Query + TanStack Router
- shadcn/ui + Tailwind CSS
- Cytoscape.js (dependency graph visualization)
- Recharts (dashboard)
- i18next (i18n frontend, vi + en)

**Hạ tầng**
- PostgreSQL 16 (1 instance, có thể thêm read replica khi cần)
- Redis (session/token blacklist, rate limit, permission cache)
- RabbitMQ (defer đến phase 3 — notification engine)
- HashiCorp Vault (defer đến phase 2 — quản lý secrets CI)
- Docker Compose (dev + on-premise prod)
- Prometheus + Grafana + Loki (observability của chính platform)

## Cấu trúc thư mục (đề xuất, chưa scaffold code)

```
.
├── CLAUDE.md
├── README.md
├── Mô tả tổng quan hệ thống     # Spec gốc tiếng Việt
├── docs/
│   ├── architecture.md           # Kiến trúc + ADRs
│   ├── data-model.md             # Schema PostgreSQL (DDL)
│   └── plan.md                   # Sprint plan + roadmap
├── backend/                      # Spring Boot multi-module
│   ├── pom.xml                   # parent POM
│   ├── api/                      # REST controllers, DTOs, OpenAPI
│   ├── core/                     # domain entities, business logic
│   ├── auth/                     # user mgmt, JWT, MFA, RBAC
│   ├── inventory/                # CRUD cho 8 nhóm tài nguyên
│   ├── dependency/               # CI relationship + impact analysis
│   ├── audit/                    # audit log + business event log
│   ├── import-export/            # Excel handler, batch rollback
│   ├── notification/             # email + webhook (phase 3)
│   ├── monitoring-adapter/       # Zabbix/Prometheus client (phase 4)
│   ├── discovery/                # auto-discovery (phase 5)
│   ├── rca/                      # rule-based correlation (phase 6)
│   ├── itsm-adapter/             # Jira/ServiceNow (phase 8)
│   └── common/                   # i18n, validation, exception, util
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── src/
│   │   ├── features/             # feature-based folders
│   │   ├── components/           # reusable components
│   │   ├── lib/                  # api client, auth, i18n
│   │   ├── routes/
│   │   └── locales/              # vi.json, en.json
│   └── public/
├── docker/
│   ├── docker-compose.yml        # dev
│   ├── docker-compose.prod.yml   # template on-prem
│   └── postgres-init/
├── scripts/                      # dev helpers (seed, migration tools)
└── .github/ (hoặc .gitlab-ci.yml)
```

## Quick start

```bash
# 1. Tạo file .env từ template
cp .env.example .env

# 2. Khởi động hạ tầng dev (Postgres + Redis)
docker compose up -d

# 3. Backend (Java 21 + Maven 3.9+)
cd backend
mvn clean install                  # build + run unit test
mvn spring-boot:run -pl api        # API tại http://localhost:8080
#   Health:    http://localhost:8080/api/v1/health
#   Swagger:   http://localhost:8080/api/swagger
#   Actuator:  http://localhost:8080/actuator

# 4. Frontend (Node 20+)
cd frontend
cp .env.example .env.local
npm install
npm run dev                        # UI tại http://localhost:5173
```

## Đăng nhập lần đầu

`AdminBootstrap` tự tạo user admin khi DB rỗng. Mặc định:

- Username: `admin`
- Email: `admin@agentx.local`
- Password: `ChangeMe@123` (đọc từ `.env: ADMIN_BOOTSTRAP_PASSWORD`)

**Bắt buộc đổi password** ngay sau lần đăng nhập đầu tiên (server set `password_changed_at = NULL`).

```bash
# Test login flow nhanh:
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"ChangeMe@123"}'
```

## Tài liệu

- [Spec gốc](Mô tả tổng quan hệ thống) — yêu cầu nghiệp vụ tiếng Việt
- [docs/architecture.md](docs/architecture.md) — quyết định kiến trúc (ADRs)
- [docs/data-model.md](docs/data-model.md) — schema database
- [docs/plan.md](docs/plan.md) — sprint plan + roadmap

## License

Internal — FPT Corporation.
