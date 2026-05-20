# Kiến trúc tổng thể

Tài liệu mô tả kiến trúc cao của hệ thống Agent-X-Operation. Đây là kiến trúc đã chốt cho **pilot 2 tháng** và là baseline cho **roadmap 12 tháng** tiếp theo.

## 1. Sơ đồ kiến trúc tổng quan

```
┌─────────────────────────────────────────────────────────────────────┐
│                            Browser (vi/en)                           │
│  React + TS + Vite | TanStack Query/Router | shadcn/ui | Cytoscape   │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ HTTPS (JWT in Authorization header)
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                  Reverse Proxy (Nginx / Traefik)                     │
│              TLS termination, gzip, rate limit cơ bản                │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│              Spring Boot Modular Monolith (1 process)                │
│ ┌─────────┬─────────┬──────────┬──────────┬───────────────────────┐ │
│ │   api   │  auth   │inventory │dependency│      audit + i18n     │ │
│ └─────────┴─────────┴──────────┴──────────┴───────────────────────┘ │
│ ┌─────────┬───────────────┬─────────────┬──────────┬──────────────┐│
│ │import-  │  notification │  monitoring │discovery │     rca      ││
│ │export   │   (phase 3)   │ adapter (4) │  (5)     │   (6)        ││
│ └─────────┴───────────────┴─────────────┴──────────┴──────────────┘│
└────────┬───────────────────────────┬────────────────────────────────┘
         │                           │
         ▼                           ▼
   ┌──────────┐              ┌──────────────┐
   │PostgreSQL│              │    Redis     │
   │    16    │              │ (cache+token)│
   └──────────┘              └──────────────┘
         │
         │ (phase 2)
         ▼
   ┌──────────┐
   │  Vault   │
   └──────────┘

External (phase 4+):  Zabbix API   Prometheus API   Jira/ServiceNow API
```

## 2. Triết lý kiến trúc

**Modular monolith, không phải microservices.** Lý do:
- Team 6 người, không có DevOps dedicated → microservices = ops overhead không trả nổi
- Pilot 2 tháng → cần velocity, không cần scale phân tán
- ~10k CI + 50 user → 1 process Spring Boot thừa sức xử lý
- Modular monolith vẫn cho phép tách thành microservices sau khi pilot xong, nếu cần

**Mỗi module có domain rõ ràng**, giao tiếp qua interface Java, không qua HTTP. Module phụ thuộc theo chiều một hướng: `inventory` không gọi `auth`; cả hai cùng dùng `core` + `common`.

## 3. Architecture Decision Records (ADR)

Các quyết định nền tảng — đã chốt với stakeholder.

### ADR-001: Modular Monolith (multi-module Maven)
**Bối cảnh**: Team 6 người, không DevOps, pilot 2 tháng.
**Quyết định**: 1 Spring Boot application, chia thành nhiều Maven module theo domain. Không deploy phân tán.
**Hệ quả tích cực**: Velocity cao, debug đơn giản, transaction xuyên module dễ. Không cần Kubernetes.
**Hệ quả tiêu cực**: Cần kỷ luật để giữ module boundary. Khi scale lớn (>100k CI hoặc >1k user) sẽ phải tách.
**Quy ước**: Mỗi module có package gốc `vn.fpt.agentx.<module>`. Cross-module gọi nhau qua **interface trong package `api`**, không gọi internal package.

### ADR-002: PostgreSQL duy nhất, không DB phân tán
**Bối cảnh**: ~10k CI, ~50 user, on-premise, không có DBA dedicated.
**Quyết định**: 1 PostgreSQL 16 instance. Khi cần scale đọc → thêm read replica. Khi cần graph layer phức tạp (>5 hop) → cân nhắc Neo4j ở phase 7+.
**Tận dụng tính năng native**:
- `JSONB` + GIN index cho `extra_attributes` linh hoạt theo từng nhóm CI
- Recursive CTE cho dependency graph (đủ cho impact analysis 5-10 hop)
- `pg_trgm` + `tsvector` cho full-text & fuzzy search
- Native partitioning cho `audit_log` (chia theo tháng)
- `INET` type cho IP address, `CIDR` cho subnet
**Hệ quả**: Không bị lock-in DB phụ. Migration sang graph DB sau này có thể làm từng module.

### ADR-003: Resource Data Model — JOINED Inheritance + JSONB
**Bối cảnh**: 8 nhóm tài nguyên có attribute rất khác nhau, nhưng chia sẻ ~15 trường chung.
**Quyết định**:
- Bảng `ci` (base) chứa các trường chung: id, code, name, resource_type, status, environment, owners, dates, tags…
- 8 bảng con (`ci_server`, `ci_database`, `ci_application`, …) FK 1-1 đến `ci(id)`
- Spring Data JPA: `@Inheritance(strategy = JOINED)` với `@DiscriminatorColumn = resource_type`
- Cột `extra_attributes JSONB` trong `ci` cho tùy chỉnh không-cấu-trúc theo khách hàng
**Tại sao không single-table?** Sẽ có ~80+ cột nullable, schema bẩn, không type-safe.
**Tại sao không table-per-class?** Mất khả năng query cross-type ("liệt kê tất cả CI thuộc phòng ban X").
**Tại sao không pure JSONB?** Mất type safety, hard validation, hiệu năng query attribute kém hơn cột thường.
**Hệ quả**: JOIN nhiều hơn nhưng có index, performance ổn ở quy mô 10k CI.

### ADR-004: Dependency Graph — Edge table + Recursive CTE
**Bối cảnh**: Phải tính impact analysis (downstream/upstream) khi 1 CI fail.
**Quyết định**:
- Bảng `ci_relationship(source_ci_id, target_ci_id, relationship_type)` với UNIQUE constraint chống duplicate.
- Index trên cả `source_ci_id` và `target_ci_id`.
- Impact analysis = recursive CTE giới hạn `MAX_DEPTH = 10` (tránh loop).
- Frontend dùng Cytoscape.js render graph.
**Tại sao không Neo4j?** Quy mô ≤10k CI, recursive CTE đủ nhanh (<200ms cho 5 hop). Thêm DB phụ = thêm ops overhead.
**Khi nào reconsider?** Khi cần shortest path đa criteria, pattern matching phức tạp, hoặc graph >100k node.

### ADR-005: Authentication — Spring Security + JWT + MFA TOTP
**Bối cảnh**: Tự xây user management (không Keycloak). Khách hàng enterprise yêu cầu MFA.
**Quyết định**:
- **Access token JWT** (HS256, TTL 15 phút) chứa userId, roles, permissions.
- **Refresh token** opaque, lưu DB (`refresh_token` table), hash bằng SHA-256, TTL 7 ngày, rotation mỗi lần refresh.
- **MFA TOTP** (Google Authenticator), bắt buộc cho role ADMIN; optional cho user thường (toggle qua setting).
- **Password**: BCrypt cost ≥ 12, policy độ phức tạp + history 5 lần gần nhất + expiry 90 ngày (configurable).
- **Account lockout**: 5 lần fail liên tiếp → khóa 15 phút.
- **Logout** = blacklist access token trong Redis đến hết TTL + revoke refresh token trong DB.
- **Permission cache** trong Redis (TTL 5 phút) để tránh query DB mỗi request.
**LDAP/AD/SSO**: Phase 9 hardening sẽ thêm SAML 2.0 + OIDC client + LDAP connector.

### ADR-006: RBAC — Role + Permission + Resource Ownership
**Bối cảnh**: Spec yêu cầu phân quyền theo role và theo ownership từng CI.
**Quyết định**:
- 3 system role mặc định: `ADMIN`, `VIEWER`, `OWNER`. Cho phép custom thêm.
- Permission theo dạng `<resource>.<action>` (vd: `ci.read`, `ci.write`, `ci.delete`, `audit.read`, `user.manage`).
- Mỗi CI có `technical_owner_id` + `business_owner_id` trong bảng `ci`.
- Quy tắc:
  - `ADMIN` thấy + sửa tất cả.
  - `VIEWER` chỉ đọc.
  - `OWNER` đọc tất cả, sửa các CI mà mình là technical hoặc business owner.
- Kiểm tra permission ở **service layer** (`@PreAuthorize` Spring Security), không tin client.

### ADR-007: Audit Log — Append-only, Partitioned by Month
**Bối cảnh**: Spec bắt buộc audit mọi mutation; volume sẽ lớn theo thời gian.
**Quyết định**:
- Bảng `audit_log` partition theo tháng (`PARTITION BY RANGE (occurred_at)`).
- Trigger Hibernate event listener tự log CREATE/UPDATE/DELETE; controller log IMPORT/EXPORT/LOGIN.
- Lưu `before_value JSONB` + `after_value JSONB` cho UPDATE.
- **Auth event log** tách riêng (`auth_audit_log`) — không partition để giữ nguyên cả lịch sử, hỗ trợ điều tra security.
- Retention: 12 tháng (configurable), partition cũ archive ra file parquet (defer phase sau).

### ADR-008: Excel Batch Import — Streaming + Single Transaction Rollback
**Bối cảnh**: Spec yêu cầu rõ: "import theo batch, lỗi thì rollback toàn bộ".
**Quyết định**:
- Dùng **Apache POI SXSSF** (streaming mode) đọc file lớn không OOM.
- Đọc toàn bộ file → validate hết → mở 1 transaction → insert/update → commit hoặc rollback.
- Limit file: **10,000 row / file** cho pilot. File lớn hơn → chia file.
- Validation 2 pass:
  - Pass 1: syntax (kiểu dữ liệu, required field, format).
  - Pass 2: business (tham chiếu CI khác tồn tại, unique constraint, ownership hợp lệ).
- Trả về user **báo cáo lỗi đầy đủ** (row số, cột nào, lỗi gì) thay vì dừng ở lỗi đầu.
- **KHÔNG dùng partial commit** dù có yêu cầu khách. Một row sai → toàn batch fail.

### ADR-009: i18n — i18next (FE) + MessageSource (BE), key-based
**Bối cảnh**: Việt + Anh từ đầu. Không retrofit về sau.
**Quyết định**:
- **Backend**: Spring `MessageSource` với file `messages_vi.properties` + `messages_en.properties`. Key dạng dot notation (`error.ci.duplicate_code`, `validation.field.required`).
- **Frontend**: `i18next` + `react-i18next` với file JSON namespace theo feature (`auth.json`, `inventory.json`, `common.json`).
- **Locale resolver**: ưu tiên `Accept-Language` header → fallback user preference (`users.language_pref`) → fallback `vi`.
- **Error response**: BE trả về `messageKey` + `params`, FE dịch. KHÔNG hardcode tiếng Việt trong BE response.
- **Database content**: tên CI, description nhập gì hiển thị nấy — không dịch. Chỉ enum/lookup table dịch (`resource_type`, `status`, `environment`).

### ADR-010: RCA Strategy — Rule-based Correlation (mức 2, không phải mức 3)
**Bối cảnh**: Khách hàng on-premise, không gọi LLM API public; không có ngân sách GPU để self-host LLM. Mức 3 (AI/LLM) không khả thi.
**Quyết định**:
- Phase 6 implement **rule-based correlation engine** + runbook library:
  - DSL/JSON rule: "IF DB:X down AND App:Y depends_on DB:X THEN App:Y likely_affected, severity=HIGH"
  - Engine chạy khi nhận alert từ monitoring adapter, output ranked list of root cause candidates.
  - Mỗi rule có thể gắn runbook (markdown) hướng dẫn xử lý.
- Tận dụng dependency graph có sẵn (ADR-004) để compute blast radius.
- **Reconsider mức 3** khi: (a) có ngân sách GPU >= RTX 4090 hoặc A100, hoặc (b) có gateway riêng cho phép gọi LLM API public.
**Hệ quả**: Phase 6 ngắn hơn dự kiến (~4 tuần thay vì 8), nhưng cần BA/SME đầu tư xây thư viện rule + runbook ban đầu.

## 4. Module dependency (giai đoạn pilot)

```
common  ◄──── auth
  ▲             ▲
  │             │
core    ◄──── inventory ◄──── dependency
                ▲                  ▲
                │                  │
            import-export        audit
                │                  ▲
                └──── api ─────────┘
```

`api` là entry point HTTP, gọi xuống các module domain. `common` chứa i18n, validation, exception, util chia sẻ.

## 5. Deployment topology (on-premise customer)

- **1 server riêng** (đủ cho pilot): 8 vCPU / 16GB RAM / 200GB SSD
  - Container: nginx, spring-boot-app, postgres, redis
  - Optional: prometheus + grafana cho self-monitor
- **2 server** (HA, post-pilot khi cần):
  - Server 1: app + redis + prometheus + grafana
  - Server 2: postgres primary + read replica (cùng host vẫn OK ở scale này, replica chỉ để failover)
- Backup: pg_dump cron hàng ngày, retention 30 ngày, lưu sang NAS/S3 của khách.

### 5.1. Truy cập qua IP (chưa có domain)

Pilot deploy trên server FPT, **truy cập bằng IP trực tiếp** (vd: `https://10.x.x.x`). Hệ quả & xử lý:

| Vấn đề | Cách xử lý pilot | Khi có domain |
|---|---|---|
| TLS cert | **Self-signed cert** tạo bằng openssl, CN = IP server, SAN = IP. Hoặc CA nội bộ FPT cấp cho IP. | Switch sang Let's Encrypt hoặc CA chính thức — drop-in, không sửa code. |
| Browser cert warning | User click "Proceed" lần đầu, hoặc admin import cert vào Windows/Mac trust store qua GPO. | Hết warning. |
| Cookie `Secure` + `SameSite` | Vẫn bật `Secure`, set `SameSite=Lax`. HTTPS bắt buộc dù IP-only — không cho phép HTTP. | Không đổi. |
| CORS origin | Whitelist `https://<ip>:<port>` cụ thể trong config. Tránh `*`. | Whitelist domain. |
| JWT `iss` claim | Set `iss = https://<ip>` trong application.yml | Đổi `iss` theo domain. |
| Email link (notification phase 3) | Link absolute `https://<ip>/...` đọc từ config `app.base-url` | Đổi 1 dòng config. |
| OpenAPI `servers` | Thêm IP vào `servers` của OpenAPI spec | Đổi config. |

**Quy ước**: tất cả URL hard-code đều cấm. Phải đi qua biến `app.base-url` trong `application.yml` để khi có domain chỉ đổi 1 chỗ.

### 5.2. Quy trình tạo self-signed cert cho pilot

```bash
# Tạo CA + cert cho IP
openssl req -x509 -nodes -newkey rsa:4096 -days 365 \
  -keyout server.key -out server.crt \
  -subj "/C=VN/O=FPT/CN=<server-ip>" \
  -addext "subjectAltName=IP:<server-ip>"

# Cài vào nginx
cp server.crt /etc/nginx/ssl/
cp server.key /etc/nginx/ssl/
chmod 600 /etc/nginx/ssl/server.key
```

Nginx config sample: `ssl_certificate /etc/nginx/ssl/server.crt; ssl_certificate_key /etc/nginx/ssl/server.key;` + redirect 80 → 443 + HSTS.

## 6. Security baseline (bắt buộc từ pilot)

- HTTPS only (TLS ≥ 1.2), HSTS, secure cookie cho refresh token.
- CSP, X-Frame-Options DENY, X-Content-Type-Options nosniff.
- Input validation ở DTO layer (Spring Validation + custom validator).
- SQL injection: 100% qua JPA/JPQL parameterized hoặc named query. **Cấm string concatenation cho SQL.**
- XSS: React tự escape; nếu cần `dangerouslySetInnerHTML` phải qua DOMPurify.
- CORS whitelist domain cụ thể, không `*`.
- Rate limit ở Redis: login 5/phút/IP, API thường 100/phút/user.
- Secret trong code = blocker CI (dùng `gitleaks` hoặc `trufflehog` trong pre-commit).
- Dependency scan: `mvn dependency-check` + `npm audit` trong CI.
