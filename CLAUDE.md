# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository state

**Phase 0 (Setup)** — kế hoạch và tài liệu nền tảng đã có; code skeleton chưa được tạo. Spec gốc ở [Mô tả tổng quan hệ thống](Mô tả tổng quan hệ thống). Tài liệu chính:

- [README.md](README.md) — tổng quan dự án, cấu trúc thư mục đề xuất, hướng dẫn setup
- [docs/architecture.md](docs/architecture.md) — kiến trúc tổng thể + ADR
- [docs/data-model.md](docs/data-model.md) — schema PostgreSQL (DDL)
- [docs/plan.md](docs/plan.md) — sprint plan pilot 8 tuần + roadmap post-pilot

## Quyết định đã chốt

| Hạng mục | Quyết định | Ghi chú |
|---|---|---|
| Backend | Java 21 + Spring Boot 3.3 | Modular monolith (multi-module Maven) |
| Frontend | React 18 + TypeScript + Vite | shadcn/ui + Tailwind |
| Database | PostgreSQL 16 | Single instance, không phân tán |
| Auth | Tự xây (Spring Security + JWT + MFA TOTP) | Không dùng Keycloak |
| Deploy | On-premise / Docker Compose, **server riêng FPT** | Per-customer, single-tenant |
| Domain | **Chưa có — truy cập qua IP** | Self-signed TLS cert; base URL qua config `app.base-url`, cấm hardcode URL |
| Scale target năm 1 | ~10k CI, ~50 concurrent user | |
| Pilot | **2 tháng**, scope giới hạn (xem [docs/plan.md](docs/plan.md)) | |
| Full scope | 12 tháng post-pilot | |
| RCA (phase 6) | **Mức 2 rule-based** (không phải mức 3 AI/LLM) | Không có ngân sách GPU |
| QA | Không có dedicated QA | Dev tự test, bake test rigor vào CI |
| Team | 3 BE + 2 FE + 1 PM | 1 BE senior kiêm DevOps |
| i18n | Việt + Anh từ đầu | i18next (FE), MessageSource (BE) |
| ITSM | Tích hợp Jira + ServiceNow | Phase 8 |
| Monitoring | Zabbix + Prometheus | Phase 4 |
| Cloud discovery | Không cần (defer vô thời hạn) | |

## Working language

Tài liệu, commit message, comment trong code: **tiếng Việt là chính**. Identifier (tên class, biến, hàm, table, column) giữ **tiếng Anh**. UI hỗ trợ song ngữ Việt+Anh từ phase 1.

## Quy ước quan trọng

- **Excel import** ở mọi module CRUD: **rollback toàn bộ batch nếu có lỗi** (yêu cầu cứng trong spec) — bọc trong 1 transaction, không commit từng row.
- **Audit log**: mọi mutation đều phải log (`audit_log` table, partitioned theo tháng). Auth events log riêng (`auth_audit_log`).
- **Secrets**: connection string, password DB của các CI **không lưu plain** — phase 1 chấp nhận lưu encrypted column tạm, phase 2 chuyển sang HashiCorp Vault.
- **Soft delete**: dùng `deleted_at` cho tất cả entity nghiệp vụ, không hard delete.
- **Cross-module call**: gọi qua interface trong package `service` của module đích. Không reach vào package `entity` của module khác.
- **i18n**: BE trả về `messageKey` (không hardcode tiếng Việt trong response). Resolve message qua `MessageSource` ở `GlobalExceptionHandler` theo `Accept-Language` của request.
- **Permission check**: dùng `@PreAuthorize("hasAuthority('...') or hasRole('ADMIN')")` ở controller. Ownership check (Owner chỉ thấy CI của mình) thực hiện ở service layer.

## Auth flow đã scaffold

**Endpoints (public — không cần token)**:
- `POST /api/v1/auth/login` → trả `LoginResponse` (status=AUTHENTICATED + tokens, hoặc MFA_REQUIRED + challengeToken)
- `POST /api/v1/auth/mfa/verify` → nhập OTP để hoàn tất login
- `POST /api/v1/auth/refresh` → rotate refresh token, cấp access mới

**Endpoints (cần token)**:
- `POST /api/v1/auth/logout`
- `GET /api/v1/me`, `POST /api/v1/me/password`, `POST /api/v1/me/mfa/{begin,confirm,disable}`, `PUT /api/v1/me/language`
- `GET|POST|PUT|PATCH|DELETE /api/v1/users` (Admin)

**AdminBootstrap**: khi DB rỗng, tự tạo user admin từ env `app.admin.bootstrap-{username,email,password}`. Password mặc định `ChangeMe@123` → **bắt buộc đổi** sau lần login đầu (server kiểm `password_changed_at = NULL`).

## Inventory module đã scaffold

**Entities (JPA JOINED inheritance)**: `Ci` (abstract base) với `@DiscriminatorColumn = resource_type`, 3 child `CiServer`/`CiDatabase`/`CiApplication` (`@DiscriminatorValue` + `@PrimaryKeyJoinColumn`). JSONB `extra_attributes` qua hibernate-types-60. Tag M-M qua `ci_tag`.

**Endpoints** (cần `ci.read`/`ci.write`/`ci.delete` hoặc role ADMIN):
- `/api/v1/inventory/servers` — CRUD CiServer + search filter (`q`, `statuses`, `environments`, `criticality`, `ownerId`, `tags`) + paging
- `/api/v1/inventory/databases`, `/api/v1/inventory/applications` — tương tự
- `/api/v1/inventory/relationships` — POST/DELETE relationship; `GET /ci/{ciId}?outgoing=true` lấy 1-hop; `GET /impact/{ciId}` downstream impact (recursive CTE, max depth 10)
- `/api/v1/inventory/tags` — CRUD tag (cần `tag.manage`)

**Pattern khi thêm resource type mới**: entity con extends Ci → repo extends JpaRepository + JpaSpecificationExecutor → service theo template `CiServerService` → controller theo template `CiServerController` → schema Excel theo `ServerExcelSchema` → import/export service theo `ServerImportService`/`ServerExportService` → controller theo `ServerImportExportController` → thêm `V?__add_ci_<type>.sql` migration.

## Excel Import/Export đã scaffold

**Endpoints** (Server/Database/Application — cùng pattern):
- `POST /api/v1/inventory/{type}/import` (multipart `file`) — cần `ci.import`. Trả `ImportResult` với status SUCCESS/FAILED + `List<ImportError>` (rowNum, column, messageKey, args)
- `GET /api/v1/inventory/{type}/export?lang=vi|en` (+ filter) — cần `ci.export`. Tải `.xlsx` (SXSSF streaming, max 50k rows)
- `GET /api/v1/inventory/{type}/template?lang=vi|en` — Tải template kèm 1 hàng mẫu + sheet "Hướng dẫn"
- `GET /api/v1/inventory/import-jobs[?mineOnly=&resourceType=]` — list job
- `GET /api/v1/inventory/import-jobs/{id}` — chi tiết + error report JSONB

**Hành vi rollback batch (cứng theo spec)**:
1. Parse + syntax validation từng cell (kiểu, format, required) — accumulate errors
2. Business validation: code trùng trong file/DB, owner email tồn tại — accumulate errors
3. Nếu **bất kỳ error** → lưu `ImportJob FAILED` qua REQUIRES_NEW (không bị rollback) → trả về user
4. Nếu sạch → save tất cả entity trong cùng `@Transactional` của `importFile`
5. Gặp `DataIntegrityViolationException` (race condition) → `setRollbackOnly()` + lưu FAILED job qua REQUIRES_NEW. **Không partial commit**.

**Giới hạn pilot**: max 10k rows/file, max 10MB file. Header chấp nhận **vi + en + key gốc** lẫn lộn.

## MFA challenge store

- Interface: `MfaChallengeStore` ở [backend/auth/.../service/MfaChallengeStore.java](backend/auth/src/main/java/vn/fpt/agentx/auth/service/MfaChallengeStore.java)
- Token: 32-byte SecureRandom, base64url no-padding (43 chars), TTL 5 phút, single-use (consume sau khi OTP đúng)
- Production: Redis (`mfa:challenge:{token}` → userId) — wired qua `MfaChallengeStoreConfig` khi có `StringRedisTemplate`
- Fallback (tests / dev không có Redis): in-memory `ConcurrentHashMap` — kích hoạt qua `@ConditionalOnMissingBean`
- Cấm: format cũ `mfa-{userId}-...` parseable đã bỏ — token không leak userId

## User management UI

Trang admin tại `/users`:
- `UserListPage` — search, lock/unlock, soft-delete, reset password
- `UserFormPage` — create/edit với role multi-select (đọc từ `GET /api/v1/roles`)
- `ResetPasswordDialog` — admin set password + force change next login
- Backend: `RoleController`, `UserService.resetPassword`, endpoint `POST /api/v1/users/{id}/reset-password`

## Dependency graph

- Endpoint: `GET /api/v1/inventory/relationships/graph/{ciId}?depth=2&direction=BOTH|OUTGOING|INCOMING` — recursive CTE 2 chiều, trả `{nodes, edges}`
- Frontend: `/inventory/dependency-graph[/:type/:id]` dùng **Cytoscape.js** + `CytoscapeGraph` + `CiSearchPicker` (tìm cross-type)
- Server detail page có link "Sơ đồ phụ thuộc" (sẽ apply cho DB/App detail tương tự)

## Form validation client-side

- Stack: **zod + react-hook-form + @hookform/resolvers** (đã có sẵn package.json)
- Schema patterns: [frontend/src/lib/validation/](frontend/src/lib/validation/) — `server.ts`, `database.ts`, `application.ts`, `user.ts`
- Helper: `components/forms/FormError.tsx` — error.message là **i18n key** (vd `validation.required`), resolve qua `t()`
- Tất cả form CRUD (Server, Database, Application, User create/edit) đều dùng RHF + zod. Pattern:
  - `useForm<...Values>({ resolver: zodResolver(schema), defaultValues })`
  - `Controller` cho TagInput/UserSelect/CiSearchPicker
  - `register("field", { valueAsNumber: true })` cho input number, `nanToUndefined` preprocess trong schema để clear field
  - User form tách `CreateForm` và `EditForm` riêng vì 2 schema khác nhau (create có password, edit không)

## Dashboard

- Endpoint: `GET /api/v1/dashboard/stats` (cần `ci.read` hoặc ADMIN)
- Trả `{ totals, byStatus, byEnvironment, byCriticality, recentActivity }` — totals có thêm key `all`
- Aggregate qua native queries trong [CiRepository.countByXxx()](backend/inventory/src/main/java/vn/fpt/agentx/inventory/repository/CiRepository.java), recent activity qua `findTop10ByOrderByOccurredAtDesc()`
- FE [DashboardPage](frontend/src/pages/DashboardPage.tsx) hiển thị 4 stat card + 3 breakdown bar chart (status/criticality/environment) + activity feed; click card → list page tương ứng

## Toast notification

- `components/ui/Toaster.tsx` cung cấp `ToastProvider` (mount ở App root) và `useToast()` hook
- API: `toast.success(title, desc?)`, `toast.error(title, desc?)`, `toast.warning(...)`, `toast.info(...)`
- Auto-dismiss 4s (error 6s); top-right; stack multiple; manual dismiss button
- Đã wire vào tất cả CRUD list pages (delete) + form pages (create/update) + User lock/unlock/reset password

## Permission-based UI gating

- `components/auth/Can.tsx`: `<Can permission="ci.write" role="ADMIN" fallback={...}>...</Can>`
- ADMIN role short-circuits permission check (match backend `@PreAuthorize("hasAuthority('X') or hasRole('ADMIN')")`)
- Đã wrap: Create/Import/Export buttons trên list pages, Edit/Delete trên detail page, Sidebar nav items
- Permission codes: `ci.read`, `ci.write`, `ci.delete`, `ci.import`, `ci.export`, `audit.read`, `user.manage`, `relationship.write`, `tag.manage`, `role.manage`

## MFA enrollment (FE)

- ProfilePage có section "Xác thực 2 lớp" với toggle bật/tắt
- Bật: dialog hiển thị QR code (base64 PNG từ BE) + secret manual + 6-digit code input
- Backend đã sẵn sàng: `POST /me/mfa/begin` (trả secret + otpAuthUri + qrPngBase64), `/confirm`, `/disable`
- Component `MfaSection` ở [components/profile/MfaSection.tsx](frontend/src/components/profile/MfaSection.tsx)
- Hook profile: `useMyProfile`, `useBeginMfa`, `useConfirmMfa`, `useDisableMfa`

## Password change polish

- ChangePasswordPage dùng zod + RHF + password strength meter (5 bar real-time)
- Schema [changePassword.ts](frontend/src/lib/validation/changePassword.ts): refines confirmPassword match, new != old, weak-password check
- `evaluatePasswordStrength(pwd)` exported để có thể reuse ở các form khác

## Audit log export

- Endpoint mới: `GET /api/v1/audit-logs/export?from=&to=&entityType=&entityId=&action=&userId=` (cần `audit.read` hoặc `ci.read` hoặc ADMIN)
- Trả CSV UTF-8 với BOM (Excel mở được tiếng Việt), max 50k rows, sort by occurredAt DESC
- FE: button "Xuất CSV" trên AuditLogPage, respect current filter (kể cả khi filter by entity via query params)

## Sprint 4 — Hardening

- **Rate limit**: in-memory sliding-window ở [common/.../ratelimit/](backend/common/src/main/java/vn/fpt/agentx/common/ratelimit/). Filter `RateLimitFilter` chạy trước Spring Security (HIGHEST_PRECEDENCE+10). Bucket riêng cho `/auth/login|mfa/verify|refresh` (mặc định 10 req/60s) và toàn bộ `/api/` (300 req/60s). Cấu hình `app.security.rate-limit.*`. Sang multi-instance ở phase 9 sẽ swap Redis.
- **Structured JSON logging**: [logback-spring.xml](backend/api/src/main/resources/logback-spring.xml) — profile `dev` pattern human-readable, profile `prod` JSON qua logstash-logback-encoder. MDC fields: `requestId`, `userId`, `userName`, `clientIp` (gắn ở `RequestIdFilter` + `JwtAuthenticationFilter`). Rolling file `logs/agentx-api.json` 100MB × 30 ngày.
- **Security headers**: CSP `default-src 'none'`, COOP `same-origin`, CORP `same-site` ở [SecurityConfig](backend/auth/src/main/java/vn/fpt/agentx/auth/security/SecurityConfig.java). Backend trả JSON nên CSP siết chặt được; FE nginx có CSP riêng cho phép `'unsafe-inline'` (Vite cần).
- **Backup/restore**: [scripts/backup/](scripts/backup/) — `pg-backup.sh` + `pg-backup.ps1` (pg_dump custom format, SHA256 checksum, retention 14 ngày), `pg-restore.sh` (DROP+CREATE + parallel restore + smoke count). Mục tiêu RTO ≤30 phút, RPO ≤24h. Cron sample trong [scripts/backup/README.md](scripts/backup/README.md).
- **OWASP Dependency-Check**: Maven profile `security-scan` ở [backend/pom.xml](backend/pom.xml) — `mvn -P security-scan verify` fail nếu CVSS ≥ 7.0. Suppression list ở [backend/dependency-check-suppressions.xml](backend/dependency-check-suppressions.xml) (mỗi mục cần ticket + review-by). FE: `npm run audit` (high+, prod deps).

## Sprint 5 — Deploy artifacts

- **Backend Dockerfile** ([backend/Dockerfile](backend/Dockerfile)): multi-stage, build với `maven:3.9-eclipse-temurin-21-alpine`, runtime `eclipse-temurin:21-jre-alpine`, non-root user `agentx`, healthcheck via `/actuator/health/liveness`, JVM tuned cho container (`MaxRAMPercentage=75`).
- **Frontend Dockerfile** ([frontend/Dockerfile](frontend/Dockerfile)): multi-stage Node 20 → nginx 1.27-alpine. Build arg `VITE_API_BASE_URL=/api`. [frontend/nginx.conf](frontend/nginx.conf) phục vụ SPA + cache 1y cho asset Vite + CSP riêng.
- **Edge proxy** ([deploy/nginx/nginx.conf](deploy/nginx/nginx.conf)): TLS termination, redirect 80→443, rate-limit thứ 2 ở nginx (`auth` 10r/m, `api` 300r/m), JSON access log, HSTS, chặn `/actuator` từ ngoài. Cert pilot self-signed qua [gen-selfsigned-cert.sh](deploy/nginx/gen-selfsigned-cert.sh).
- **docker-compose.prod.yml** ([docker-compose.prod.yml](docker-compose.prod.yml)): postgres + redis + backend + frontend + nginx. Postgres/Redis KHÔNG expose port ra host (internal network). Secret qua `.env.prod` (mẫu [deploy/.env.prod.example](deploy/.env.prod.example)).
- **Demo data seeder** ([backend/api/.../seed/DemoDataSeeder.java](backend/api/src/main/java/vn/fpt/agentx/api/seed/DemoDataSeeder.java)): chạy khi `app.demo-data.enabled=true` VÀ bảng `ci` rỗng. Tạo 50 server + 20 DB + 20 app + 10 net device + 8 storage + 12 SSL cert + relationships. Reproducible random seed.
- **GitHub Actions** ([.github/workflows/ci.yml](.github/workflows/ci.yml)): job `backend` (mvn verify với Testcontainers), `backend-security` (OWASP, PR + main), `frontend` (lint + type-check + build + npm audit), `docker-build` (smoke build cả 2 image trên main).

## Phase 2 full — 5 CI types mới

Mỗi type theo pattern: entity extends `Ci` → repository (JpaRepository + JpaSpecificationExecutor) → service (search + CRUD + softDelete) → controller (CRUD + `@PreAuthorize`) → Excel schema/import/export/controller → FE types/api/hooks/list/detail/form/import.

| Type | Migration | Entity | Endpoint | FE pages |
|---|---|---|---|---|
| Network Device | V2 `ci_network_device` | `CiNetworkDevice` | `/api/v1/inventory/network-devices` | list+detail+form+import |
| Storage | V2 `ci_storage` | `CiStorage` | `/api/v1/inventory/storage` | list+detail+form+import |
| Cloud Resource | V2 `ci_cloud_resource` | `CiCloudResource` | `/api/v1/inventory/cloud-resources` | list+detail+form+import |
| Software License | V2 `ci_software_license` | `CiSoftwareLicense` | `/api/v1/inventory/software-licenses` | list+detail+form+import |
| SSL Certificate | V2 `ci_ssl_certificate` | `CiSslCertificate` | `/api/v1/inventory/ssl-certificates` | list+detail+form+import |

**Migration**: [V2__phase2_ci_types.sql](backend/inventory/src/main/resources/db/migration/V2__phase2_ci_types.sql) — không re-declare `vendor` (đã có ở `ci` base).

**SSL Certificate endpoint phụ**: `GET /api/v1/inventory/ssl-certificates/expiring?days=60` — list cert sắp hết hạn, sort by `valid_to` ASC. FE hook `useExpiringSslCertificates(days)`. Response có `daysUntilExpiry` (BE tính). FE detail có expiry badge color-coded (đỏ < 0, amber ≤30, yellow ≤60, xanh ≥60).

**Software License**: response có `seatsAvailable` + `daysUntilExpiry` được BE tính sẵn, không cần FE compute. FE detail có seats progress bar.

**Storage**: FE list + detail có usage % progress bar (>90% đỏ, >75% amber, ngược lại xanh). DB check constraint `chk_storage_used` đảm bảo `used_tb <= capacity_tb`.

**Cloud Resource**: có `tagsJson` (JSONB) lưu raw cloud tags (khác với CMDB tags của Ci base). Provider list: AWS/AZURE/GCP/OCI/FPT_CLOUD/VIETTEL_CLOUD/VNG_CLOUD. FE list có color-coded provider badge.

**Excel import/export pattern** (giống Server/Database/Application):
- 3 endpoint per type: `POST /import`, `GET /export?lang=`, `GET /template?lang=`
- Permission: `ci.import` / `ci.export`
- Schema files: [networkdevice/](backend/inventory/src/main/java/vn/fpt/agentx/inventory/importexport/networkdevice/), [storage/](backend/inventory/src/main/java/vn/fpt/agentx/inventory/importexport/storage/), [sslcertificate/](backend/inventory/src/main/java/vn/fpt/agentx/inventory/importexport/sslcertificate/), [softwarelicense/](backend/inventory/src/main/java/vn/fpt/agentx/inventory/importexport/softwarelicense/), [cloudresource/](backend/inventory/src/main/java/vn/fpt/agentx/inventory/importexport/cloudresource/)
- Tuân thủ rollback batch (cứng theo spec): syntax + business validation accumulate errors → fail toàn batch nếu có lỗi → REQUIRES_NEW lưu `ImportJob FAILED`
- FE: `<TypeName>ImportPage` dùng shared `CiImportWizard` component (upload + dry-run + commit). List page có Import/Export/Template button gated by `Can permission`

**FE form pattern** (RHF + zod): 5 form pages dùng shared `@/components/forms/FormFields` (`Field`, `SelectInput`, `STATUS_OPTIONS`, `ENV_OPTIONS`, `CRIT_OPTIONS`). Detail page dùng shared `DetailSection`. Cross-field validation qua zod `.refine()` (e.g. SSL `validFrom <= validTo`, License `seatsUsed <= seatsTotal`, Storage `usedTb <= capacityTb`).

## Phase 2 — Upstream impact

- Endpoint: `GET /api/v1/inventory/relationships/dependencies/{ciId}` — CI mà `{ciId}` đang phụ thuộc (ngược chiều quan hệ).
- Cùng pattern với `GET /impact/{ciId}` (downstream), share helper `resolveImpactRows()` trong service.
- Recursive CTE với cycle detection qua `path` array (max depth 10).

## Phase 3 — Lifecycle workflow

- **State machine**: [LifecycleStateMachine.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/lifecycle/LifecycleStateMachine.java) — luật transition: `PLANNED→{PROCURED,RETIRED}`, `PROCURED→{IN_USE,RETIRED}`, `IN_USE→{MAINTENANCE,RETIRED}`, `MAINTENANCE→{IN_USE,RETIRED}`, `RETIRED→DISPOSED`, `DISPOSED→∅`.
- **ADMIN force**: param `force=true` trên transition request, ADMIN role mới được dùng (skip state machine).
- **History**: bảng `ci_lifecycle_event` log từng transition (from→to, reason, occurredBy, metadata JSONB).
- **Endpoint**: `GET /api/v1/inventory/ci/{ciId}/lifecycle/{history,next-states}`, `POST .../transition`. Permission `lifecycle.transition` hoặc ADMIN.
- **Emit event**: mỗi transition publish `DomainEvent` type `CI_STATUS_CHANGED` (severity WARNING nếu RETIRED/DISPOSED).
- **FE**: `LifecycleSection` component đặt trên Server detail page (mở rộng cho các type khác theo cùng pattern). Dropdown chỉ list allowed transitions; ADMIN xem cả force option với checkbox xác nhận.

## Phase 3 — Contract management

- **Entity** [Contract.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/contract/entity/Contract.java) — type (WARRANTY/SUPPORT/MAINTENANCE/LEASE/SLA/LICENSE/OTHER), status (DRAFT/ACTIVE/EXPIRED/TERMINATED), endDate, autoRenew, value+currency, payment terms, attachment URL.
- **M-M với CI** qua `ci_contract` (linkedCis trong response để FE hiển thị + click sang detail).
- **Endpoints**: `/api/v1/contracts` CRUD; filter `q`, `vendor`, `types[]`, `statuses[]`, `ownerId`, `ciId`, `expiringWithinDays`. Permission `contract.read|write|delete`. ADMIN/OWNER có read+write, VIEWER chỉ read.
- **FE**: `/contracts` list (color-coded expiry badge), `/contracts/:id` detail (CI links + attachment download), `/contracts/new|:id/edit` form (zod + RHF).

## Phase 3 — Notification engine (outbox pattern)

**Flow**:
1. Service code publish `DomainEvent` qua `ApplicationEventPublisher` (in-memory event).
2. `NotificationOutboxWriter` (`@TransactionalEventListener AFTER_COMMIT`, async, REQUIRES_NEW) ghi event vào bảng `notification_event` PENDING.
3. `NotificationDispatcher` (scheduled `app.notification.dispatch.poll-ms=5000`) đọc PENDING, fan-out:
   - INBOX: tạo `notification_delivery` cho mọi user subscribe (event_type match hoặc `*`).
   - EMAIL: tương tự, chỉ gửi nếu user có email + chưa deleted.
   - WEBHOOK: tạo delivery cho mọi `webhook_endpoint` enabled khớp event_type.
4. `NotificationDeliveryRunner` (scheduled `app.notification.delivery.poll-ms=10000`) đọc PENDING delivery, gọi sender tương ứng (`EmailSender`/`WebhookSender`). INBOX không cần send — chỉ tồn tại trong DB.
5. Retry backoff: 60/300/1800/7200/43200s, tối đa 5 lần → FAILED.

**Channels**:
- **INBOX**: API `GET /api/v1/notifications/inbox`, `unread-count` (polling 30s ở FE), `POST {id}/read|read-all`. Render template inline trong `NotificationTemplateService` (hard-coded vi+en pilot).
- **EMAIL**: Spring Mail (`spring-boot-starter-mail`). Bật khi `app.notification.email.enabled=true`. From + locale qua config.
- **WEBHOOK**: HTTP POST JSON `{id, eventType, entityType, entityId, severity, occurredAt, payload}`. Header `X-AgentX-Event`. CRUD endpoint `/api/v1/notifications/webhooks` (cần `notification.admin`).

**Subscription**: `/api/v1/notifications/subscriptions` (user-level), `/event-types` trả `DomainEventTypes.ALL`. Mỗi row = (eventType × channel × enabled). Default: tất cả user có subscription `(*, INBOX, true)` (seed trong V3 migration).

**Event types** (`DomainEventTypes`): `CI_STATUS_CHANGED`, `CI_CREATED`, `CI_DELETED`, `SSL_EXPIRING/EXPIRED`, `LICENSE_EXPIRING/EXPIRED`, `CONTRACT_EXPIRING/EXPIRED`, `WARRANTY_EXPIRING`, `IMPORT_JOB_FAILED/COMPLETED`, `USER_LOCKED`.

**ExpiringAlertsJob** ([ExpiringAlertsJob.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/notification/service/ExpiringAlertsJob.java)): cron `0 0 2 * * *` (override `app.notification.expiring.cron`). Scan SSL/license/contract trong vòng 90d, emit event tương ứng (severity ERROR nếu đã hết, WARNING nếu ≤7d, INFO ngược lại). Pilot không lưu dedupe state → re-emit mỗi ngày.

**FE**:
- `NotificationBell` ở Header — badge unread count (auto-refresh 30s), dropdown 8 item mới nhất, link sang `/notifications`.
- `/notifications` (`InboxPage`) — full paginated list, severity bar (red/amber/blue), mark read.
- `/notifications/settings` (`SubscriptionSettingsPage`) — matrix event × channel, checkbox toggle.

## Phase 4 — Monitoring integration

**Strategy pattern**: interface [MonitoringSource.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/monitoring/source/MonitoringSource.java) — methods `ping`, `discoverTargets`, `fetchHealth`. 2 implementation:
- **[ZabbixSource](backend/inventory/src/main/java/vn/fpt/agentx/inventory/monitoring/source/ZabbixSource.java)**: JSON-RPC 2.0 (`api_jsonrpc.php`). Auth qua API token (header `Authorization: Bearer`). Endpoints: `host.get` (discovery), `trigger.get only_true=true` (fetch). Severity mapping: priority ≥4 → DOWN, ≥2 → DEGRADED.
- **[PrometheusSource](backend/inventory/src/main/java/vn/fpt/agentx/inventory/monitoring/source/PrometheusSource.java)**: HTTP `/api/v1/query`. Auth qua bearer hoặc basic. Health derivation: query `up{instance=...}` (0/1), nếu UP thì check `ALERTS{alertstate="firing",...}` để xác định DEGRADED. external_ref format: `"job|instance"`.

**Bảng (V4)**: `monitoring_source` (config endpoint), `ci_monitoring_link` (M-M qua external_ref), `ci_health_snapshot` (1 row per (ci × source), upsert).

**Endpoints**:
- `/api/v1/monitoring/sources` CRUD — permission `monitoring.admin`. `POST /{id}/test` ping. `POST /{id}/auto-match` discover + match với CiServer theo hostname/IP.
- `/api/v1/monitoring/ci/{ciId}/health` — trả `CiHealthResponse{overallStatus, overallSeverity, perSource[]}`. Permission `monitoring.read` hoặc `ci.read`.
- `/api/v1/monitoring/ci/{ciId}/links` GET, `/api/v1/monitoring/links` POST + DELETE — manage link.

**Aggregate rule** ([CiHealthService](backend/inventory/src/main/java/vn/fpt/agentx/inventory/monitoring/service/CiHealthService.java)): bất kỳ source DOWN → overall DOWN; có DEGRADED → DEGRADED; tất cả UP (kể cả mix với UNKNOWN) → UP; còn lại → UNKNOWN. Cache Caffeine 30s (`app.monitoring.cache-ttl-seconds`), invalidate khi snapshot đổi.

**Sync job** [MonitoringSyncJob](backend/inventory/src/main/java/vn/fpt/agentx/inventory/monitoring/service/MonitoringSyncJob.java): scheduled mỗi 30s (`app.monitoring.sync.poll-ms`), respect `poll_interval_seconds` per source. Mỗi source: list link → fetchHealth cho từng external_ref → `updateSnapshot()`. Lỗi source-level → log + cập nhật `last_poll_status=FAILED` + emit `MONITORING_SOURCE_FAILED` event.

**Domain events mới** (integrate Phase 3 notification):
- `CI_HEALTH_DOWN` — phát hành lần đầu khi 1 source chuyển sang DOWN
- `CI_HEALTH_RECOVERED` — khi CI trở lại UP từ DOWN/DEGRADED
- `MONITORING_SOURCE_FAILED` — khi source không poll được (auth/network)

→ User subscribe các event này qua trang `/notifications/settings` để nhận INBOX/EMAIL alert.

**WebSocket real-time** ([WebSocketConfig](backend/inventory/src/main/java/vn/fpt/agentx/inventory/monitoring/config/WebSocketConfig.java)): STOMP endpoint `/ws` (SockJS fallback). Khi snapshot đổi status → `SimpMessagingTemplate.convertAndSend("/topic/ci/{ciId}/health", CiHealthResponse)`. Pilot không auth WS handshake (Phase 9).

**FE**:
- `HealthBadge` component — render status với icon + màu (UP green, DOWN red, DEGRADED amber, UNKNOWN slate).
- `HealthSection` đặt trên `ServerDetailPage` — hiển thị overall + per-source. Subscribe WS qua `useHealthSocket(ciId)` → `qc.setQueryData` cập nhật instant. Admin có thể link/unlink source.
- `/settings/monitoring` (`MonitoringSourceListPage`) — list với last_poll_status badge, action Test / Auto-match / Delete.
- `/settings/monitoring/new|:id/edit` (`MonitoringSourceFormPage`) — form CRUD. Field auth token + password ẩn (chỉ hiển thị flag `hasAuthToken`/`hasPassword` ở response).
- Vite proxy đã add `/ws` (`ws: true`) để dev WebSocket xuyên qua Vite dev server.

**Permission**: `monitoring.read` (ADMIN/OWNER/VIEWER), `monitoring.admin` (chỉ ADMIN).

## Phase 8 — ITSM integration (Jira + ServiceNow)

**Strategy pattern**: interface [ItsmAdapter.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/itsm/adapter/ItsmAdapter.java) — methods `ping`, `createTicket`, `fetchTicket`, `parseWebhookPayload`. 2 implementation:
- **[JiraAdapter](backend/inventory/src/main/java/vn/fpt/agentx/inventory/itsm/adapter/JiraAdapter.java)** — Jira Cloud REST v3. Auth Basic (`email:api_token`). Endpoints `/rest/api/3/issue`, `/issue/{key}`, `/myself`. Description gửi ADF (Atlassian Document Format). Status category mapping qua `statusCategory.key` (new → OPEN, indeterminate → IN_PROGRESS, done → RESOLVED/CLOSED).
- **[ServiceNowAdapter](backend/inventory/src/main/java/vn/fpt/agentx/inventory/itsm/adapter/ServiceNowAdapter.java)** — Table API. Auth Basic. Default table = `projectKey` (vd "incident"). Endpoint `/api/now/table/{table}`. Field: `short_description`, `description`, `priority`, `assigned_to`, `cmdb_ci`. State mapping: 1/2 → OPEN, 3/4 → IN_PROGRESS, 6 → RESOLVED, 7/8 → CLOSED.

**Bảng (V5)**: `itsm_config` (config + auth + project key + webhook secret), `ci_ticket_link` (M-M ticket × CI, snapshot status/priority/assignee/title + raw payload JSONB), `ticket_status_history` (mỗi lần status đổi qua webhook).

**Endpoints**:
- `/api/v1/itsm/configs` CRUD — permission `itsm.admin`. `POST /{id}/test` ping.
- `/api/v1/itsm/ci/{ciId}/tickets` list ticket của CI. Permission `itsm.read` hoặc `ci.read`.
- `/api/v1/itsm/tickets` POST tạo mới qua adapter — permission `itsm.create_ticket`.
- `/api/v1/itsm/tickets/link` POST link ticket có sẵn (fetch + persist).
- `/api/v1/itsm/tickets/{linkId}` DELETE soft-unlink.
- `/api/v1/itsm/webhook/{configId}` POST — **PUBLIC** (signature verify thay JWT). Jira gửi header `X-Hub-Signature-256: sha256=...`, ServiceNow `X-AgentX-Signature`. HMAC-SHA256(body, `webhook_secret`).

**Outbound flow**: User vào CI detail → "Tạo ticket" → chọn config + nhập summary → `TicketService.createTicket` gọi adapter → adapter trả `TicketSnapshot` → persist `ci_ticket_link` + emit `TICKET_CREATED`.

**Inbound webhook flow**: Jira/SN POST → controller pass body + headers tới `ItsmWebhookService.receive(configId, body, headers, sig)` → verify HMAC (constant-time compare) → adapter `parseWebhookPayload()` → chuẩn hoá `TicketEvent{externalId, snapshot, type}` → `TicketService.applyWebhookEvent` upsert link + log `ticket_status_history` nếu status đổi + emit `TICKET_STATUS_CHANGED` / `TICKET_RESOLVED` / `TICKET_CLOSED`.

**Domain events mới** (integrate Phase 3 notification engine):
- `TICKET_CREATED` — user tạo ticket từ CMDB hoặc link ticket có sẵn
- `TICKET_STATUS_CHANGED` — webhook báo status đổi (any → any)
- `TICKET_RESOLVED`, `TICKET_CLOSED`

→ Subscribe trong `/notifications/settings` để nhận INBOX/EMAIL khi ticket update.

**Permission**: `itsm.read` (ADMIN/OWNER/VIEWER), `itsm.create_ticket` (ADMIN/OWNER), `itsm.admin` (ADMIN).

**FE**:
- `TicketsSection` đặt trên `ServerDetailPage` — list ticket với status category badge (OPEN blue, IN_PROGRESS amber, RESOLVED green, CLOSED slate). 2 mode: tạo mới hoặc link existing.
- `/settings/itsm` admin page — CRUD config + Test button + hiển thị Webhook URL để copy paste vào Jira/SN config.
- Auth fields ẩn (chỉ hiển thị flag `hasAuthToken`/`hasPassword`/`hasWebhookSecret`).
- Sidebar thêm "ITSM" (visible với permission `itsm.admin`).

**Security note**: Webhook endpoint `permitAll` ở [SecurityConfig](backend/auth/src/main/java/vn/fpt/agentx/auth/security/SecurityConfig.java) — bảo vệ qua HMAC verify ở service layer, không phụ thuộc JWT.

## Phase 6 — RCA rule-based + Runbook library

**Mục tiêu**: tự động hoá phán đoán nguyên nhân khi alert / incident, suggest runbook xử lý. Theo ADR-010 không dùng AI/LLM — chỉ rule do user định nghĩa.

**Bảng (V6)**: `incident`, `incident_suspect`, `incident_event` (timeline), `rca_rule`, `runbook`.

**Rule engine** ([RuleEngineService.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/rca/service/RuleEngineService.java)):
- WHEN predicates (NULL = wildcard): `event_type`, `severity`, `resource_type`, `tag`
- THEN strategy: `SELF` (chính CI nguồn), `UPSTREAM` / `DOWNSTREAM` (recursive CTE qua `ci_relationship`, depth = `then_max_depth`), `TAG_MATCH` (CI cùng tag), `SAME_DC` (placeholder phase 7)
- Score = `weight - depth × 10`, min = 1 → relations xa hơn rank thấp hơn
- Upsert suspect qua UK (incident × ci × rule_code) — không trùng

**Auto-open incident** ([IncidentAutoOpenListener.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/rca/service/IncidentAutoOpenListener.java)): khi Phase 4 monitoring emit `CI_HEALTH_DOWN` → listener tự `openFromEvent(MONITORING, "ci-{id}", ...)`. De-dup theo `(source, source_ref)` — re-fire không sinh incident mới.

**Incident lifecycle**: `OPEN → INVESTIGATING → RESOLVED → CLOSED` (cho phép REOPEN từ RESOLVED/CLOSED về OPEN). Mỗi transition log vào `incident_event` + emit domain event (`INCIDENT_OPENED`, `INCIDENT_STATUS_CHANGED`, `INCIDENT_RESOLVED`, `INCIDENT_CLOSED`) — integrate Phase 3 notification.

**Endpoints**:
- `/api/v1/incidents` — CRUD + search filter (`q`, `statuses`, `severities`, `sources`, `ciId`)
- `/api/v1/incidents/{id}` — chi tiết: incident + suspects (sorted by score DESC) + timeline ASC
- `/api/v1/incidents/{id}/comment` — POST `{message}` → COMMENT event
- `/api/v1/incidents/{id}/status` — POST `{status, message?}` → đổi status + emit event
- `/api/v1/incidents/{id}/reevaluate` — xoá suspects cũ + chạy lại rule engine (dùng khi sửa rule)
- `/api/v1/runbooks` CRUD + `/by-resource-type/{type}` → list runbook áp dụng cho 1 CI type
- `/api/v1/rca-rules` CRUD + `/strategies` → enum list

**Sequence number**: `INC-YYYY-NNNN` sinh qua `MAX(SUBSTRING(code FROM 10)::INT)` per year. Synchronized method ở service.

**Permissions** (V6 seed): `incident.read`, `incident.write` (comment + open), `incident.close` (status change + RESOLVED/CLOSED), `rca.admin`, `runbook.read`, `runbook.write`, `runbook.delete`. ADMIN có tất cả; OWNER có incident + runbook read/write; VIEWER chỉ read.

**Seed (V6)**: 4 runbook starter (RB-SERVER-DOWN, RB-DB-SLOW, RB-SSL-EXPIRED, RB-APP-DOWN) + 4 rule mặc định (R-SELF luôn match, R-UPSTREAM-HEALTH cho `CI_HEALTH_DOWN`, R-DOWNSTREAM-HEALTH impact zone, R-SSL-EXPIRED-RUNBOOK link tới runbook renew).

**FE**:
- `/incidents` list (filter: chỉ mở vs tất cả; severity icon + status badge color-coded)
- `/incidents/new` — manual open (title, severity, ciId, description)
- `/incidents/:id` — 3 cột: mô tả/resolution/timeline (left), suspects panel (right). Suspects có score badge + link tới CI detail + link runbook. Actions: bắt đầu điều tra / resolve (prompt resolution) / đóng / mở lại / re-evaluate.
- `/runbooks` list + `/runbooks/:id` detail (whitespace-pre-wrap pilot — phase 7+ swap react-markdown) + `/runbooks/new|:id/edit` form (textarea Markdown, tags CSV, resource type dropdown)
- `/settings/rca-rules` admin (table) + `/settings/rca-rules/new|:id/edit` (WHEN/THEN form với common event types dropdown + runbook picker)
- Sidebar: "Incident", "Runbook" (cần permission read), "RCA Rules" (cần `rca.admin`)
- Notification template ([NotificationTemplateService.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/notification/service/NotificationTemplateService.java)) cần case cho `INCIDENT_OPENED` etc. — pilot tận dụng default case (fallback "Event {{eventType}} on {{entityType}}:{{entityId}}")

**Auto-open flow E2E**: Zabbix báo host down → ZabbixSource cập nhật snapshot → Phase 4 emit `CI_HEALTH_DOWN` payload `{ciId, ciCode, ciName, message}` → `IncidentAutoOpenListener` (@Async) gọi `IncidentService.openFromEvent` → incident mới + run RuleEngine + emit `INCIDENT_OPENED` → outbox writer ghi notification_event → dispatcher fan-out INBOX/EMAIL → bell icon ở FE update qua poll 30s.

## Phase 7 — Dashboard tuỳ biến + Báo cáo

**Mục tiêu**: dashboard widget configurable + pre-built report templates xuất CSV.

**Bảng (V7)**:
- `dashboard` (code unique, name, description, is_system, owner_id NULL = shared, sort_order, soft-delete)
- `dashboard_widget` (dashboard_id FK, widget_type CHECK, title, position, cols/rows grid 1-12, config JSONB)
- `report_run` (template_code, status PENDING/RUNNING/COMPLETED/FAILED, started/completed_at, file_url, rows_count, triggered_by, error_message)
- Permissions: `dashboard.read`, `dashboard.write`, `dashboard.share` (chia sẻ + sửa system), `report.run`, `report.read`
- Seed: 1 system dashboard "SYS-OPS" với 8 widget mẫu (4 KPI card + 2 count_by_dimension + 1 expiring_list + 1 incident_list)

**Widget types** ([WidgetDataService.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/dashboardv2/service/WidgetDataService.java)):
- `KPI_CARD` — config `{metric}`. Metrics: `ci.total`, `incident.open`, `ssl.expiring_60`, `license.expiring_60`, `contract.expiring_60`
- `COUNT_BY_DIMENSION` — config `{dimension}`. Dimensions: `status`, `environment`, `criticality`, `resource_type`, `incident_severity`, `incident_status`
- `EXPIRING_LIST` — config `{days, types[], limit}`. Aggregates SSL + license + contract sorted by daysLeft ASC
- `INCIDENT_LIST` — config `{limit}`. Latest incidents by openedAt DESC
- `RECENT_ACTIVITY` — audit log top-N
- `TEXT_BLOCK` — config `{markdown}`. Static markdown rendered whitespace-pre-wrap

**Visibility rules**:
- System dashboard: tất cả user xem được (cần `dashboard.read`)
- Shared (owner_id NULL, is_system=false): xem được, sửa cần `dashboard.share` hoặc ADMIN
- Personal (owner_id = user): chỉ owner + ADMIN xem/sửa
- Không xóa được system dashboard

**Endpoints**:
- `GET /api/v1/dashboards` — list visible (system + shared + của tôi)
- `GET /api/v1/dashboards/{id}` — chi tiết + widgets
- `GET /api/v1/dashboards/widgets/{widgetId}/data` — resolve data cho 1 widget (FE polls 60s)
- POST/PUT/DELETE — CRUD chuẩn

**Report templates** ([ReportService.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/dashboardv2/service/ReportService.java)) — pilot 3 template hard-coded:
- `INVENTORY_SUMMARY` — pivot CI theo resource_type với count status/criticality/env
- `EXPIRING_90D` — SSL + License + Contract sắp hết hạn trong 90d (UNION ALL)
- `INCIDENT_SUMMARY` — incident 30d qua group by severity + status + source

**Output**: CSV UTF-8 với BOM (Excel mở tiếng Việt đúng). Lưu in-memory `ConcurrentHashMap` (pilot only — restart BE mất cache, lúc đó download tự re-run). Phase 8+ chuyển sang S3/file system + Quartz scheduled.

**Endpoints**:
- `GET /api/v1/reports/templates` — list template codes
- `GET /api/v1/reports?page=&size=` — history runs sort by createdAt DESC
- `POST /api/v1/reports/run/{templateCode}` — chạy synchronous, trả `ReportRun` COMPLETED hoặc FAILED
- `GET /api/v1/reports/{id}` — detail
- `GET /api/v1/reports/{id}/download` — tải CSV (attachment header)

**FE**:
- `/dashboards` — list cards với badge System/Shared
- `/dashboards/:id` — view grid 12-cột (Tailwind), widgets tự render qua `WidgetRenderer`. Bar chart bằng div progress thuần (không Recharts để giữ scope nhỏ)
- `/dashboards/new|:id/edit` — widget editor: chọn type → auto load default config → tinh chỉnh cols/rows/config + Move Up/Down + Delete
- `/reports` — list templates (Run button) + history với polling 5s; Download chỉ hiện khi COMPLETED
- Sidebar thêm "Dashboard tuỳ biến" + "Báo cáo"

## Phase 5 — Auto-discovery (scaffold pilot)

**Mục tiêu**: giảm công nhập liệu tay bằng cách phát hiện CI tự động.

**Phạm vi pilot**: chỉ scaffold + probe FILE_IMPORT (paste JSON từ tool ngoài). Probe SNMP/SSH/WinRM là stub throw `UnsupportedOperationException`. Phase 5.5 (post-pilot) sẽ thay implementation thực bằng SNMP4J + sshd-mina mà không cần đổi bất cứ thứ gì khác.

**Bảng (V8)**:
- `discovery_credential` — config credential (SSH_PASSWORD/SSH_KEY/WINRM/SNMP_V2/SNMP_V3). Pilot lưu `encrypted_value` plaintext placeholder; phase 9 migrate sang Vault
- `discovery_session` — 1 lần chạy probe. Có `probe_type` (CHECK), `status` (PENDING/RUNNING/COMPLETED/FAILED/CANCELLED), `summary` JSONB chứa `{total, matched, new, conflicting}`
- `discovery_finding` — kết quả từng host. Có identification fields (hostname/fqdn/ip/mac/serial/vendor/model), `fingerprint` JSONB (raw data từ probe), `match_status` (NEW/MATCHED/CONFLICTING/IGNORED), `applied` flag + `apply_action` (CREATED/UPDATED/SKIPPED)
- Permissions: `discovery.read`, `discovery.write` (chạy probe), `discovery.apply` (áp dụng vào CMDB), `discovery.admin` (quản lý credential)

**Probe pattern** ([Probe.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/discovery/probe/Probe.java)): interface với `type()` + `run(session, input)` trả `List<DiscoveryFinding>`. Pilot:
- `FileImportProbe` — input là JSON array, parse → entity. Hỗ trợ cả `FILE_IMPORT` và `MANUAL_BATCH`
- `StubSnmpProbe`, `StubSshProbe` — throw `UnsupportedOperationException` với hint dùng FILE_IMPORT

**Reconciliation** ([ReconciliationService.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/discovery/service/ReconciliationService.java)) — chỉ match `SERVER` ở pilot:
- Priority: serial (100) → mac (90) → hostname (80) → fqdn (80) → ip (70)
- 0 match → `NEW`
- 1 match → `MATCHED` + set `matched_ci_id`
- ≥2 match → `CONFLICTING` (operator review tay)

**Apply** ([ApplyService.java](backend/inventory/src/main/java/vn/fpt/agentx/inventory/discovery/service/ApplyService.java)):
- `NEW` → tạo CiServer mới với `code = DSCV-{hostname/serial/ip}` (collision → append finding id)
- `MATCHED` → overlay non-null fields lên CI hiện có (không ghi đè hostname/manufacturer nếu đã có). Lưu `fingerprint` vào `extra_attributes`
- `CONFLICTING`/`IGNORED` → SKIPPED
- Idempotent: re-apply finding đã applied → return previous `apply_action`

**Endpoints**:
- `POST /api/v1/discovery/sessions` — tạo + chạy probe synchronous (pilot). Phase 5.5 sẽ chuyển async qua Quartz
- `GET /api/v1/discovery/sessions` — list paginated
- `GET /api/v1/discovery/sessions/{id}` + `/findings` — chi tiết + findings list
- `POST /api/v1/discovery/sessions/findings/{id}/apply` — apply 1 finding
- `POST /api/v1/discovery/sessions/findings/apply-batch` — apply nhiều, body `{findingIds: [...]}`, trả `{created, updated, skipped}`
- `POST /api/v1/discovery/sessions/findings/{id}/ignore` — đánh dấu IGNORED
- `/api/v1/discovery/credentials` CRUD — cần `discovery.admin`

**FE**:
- `/discovery` — list session với badge status + summary stats (new/matched/conflicting), polling 5s
- `/discovery/new` — form chọn probe_type + paste JSON sample (FILE_IMPORT default với sample data hợp lệ)
- `/discovery/{id}` — table findings với checkbox select-all + Apply batch button. Mỗi row có badge match + apply/ignore action; link sang CI nếu MATCHED
- `/settings/discovery-credentials` — CRUD credential (modal form, secret field placeholder "•••••• (đã có)" khi edit)
- Sidebar: "Auto-discovery" (cần `discovery.read`) + "Credential discovery" (cần `discovery.admin`)

**Migration path**: khi có ngân sách + lab credential từ khách → thêm 2 file `SnmpScanProbe.java` (SNMP4J `host.discover` qua CIDR) + `SshProbeService.java` (sshd-mina ssh exec) implement interface `Probe`, register bean → tự thay thế stub. Không sửa controller hoặc reconciliation.

## Phase 9 — Hardening + Enterprise auth (scaffold)

**Mục tiêu pilot**: scaffold cho SSO/LDAP + security event stream + compliance docs + pen-test prep. Không nhúng spring-security-saml2 / ldaptive / Vault (deps nặng + cần IdP/secret server). Phase 9.5 implement thật.

**Bảng (V9)**:
- `auth_provider` — config SAML/LDAP/OIDC/LOCAL provider. SAML có entityId/ssoUrl/sloUrl/signingCert. LDAP có url/baseDn/userDnPattern/bindDn/bindPassword/groupSearchBase/syncCron. Common: `attribute_mapping` JSONB (vd `{"username":"NameID","email":"mail"}`) + `group_role_mapping` JSONB (vd `{"agentx-admin":"ADMIN"}`)
- Extend `users` với `provider_id` + `external_subject` để track federated identity
- `security_event` — log security event không phải auth (config change, sensitive access, integrity check fail). Khác `audit_log` (mutation) và `auth_audit_log` (login events)

**Permissions mới** (V9 seed): `auth_provider.admin`, `security_event.read` — chỉ ADMIN.

**Auth provider service** ([AuthProviderService.java](backend/auth/src/main/java/vn/fpt/agentx/auth/service/AuthProviderService.java)):
- CRUD config — pilot scaffold
- `test(id)` stub trả message gợi ý cho từng provider type. Phase 9.5 sẽ thay thế:
  - SAML: fetch metadata + verify cert
  - LDAP: bind test với credential lưu sẵn
- LOCAL provider không xoá được (sentinel)

**Endpoints**:
- `/api/v1/auth/providers` CRUD + `POST /{id}/test` — cần `auth_provider.admin`
- `/api/v1/security-events` paginated, sort by occurredAt DESC — cần `security_event.read`
- `/.well-known/security.txt` (RFC 9116) — public, generate từ config `app.security.contact-email` + `expires`
- `/.well-known/healthcheck` — public health probe

**Hardening artifacts**:
- [PermissionsPolicyFilter.java](backend/common/src/main/java/vn/fpt/agentx/common/web/PermissionsPolicyFilter.java) — thêm header `Permissions-Policy` disable browser sensor (camera/geo/mic). Spring Security 6.3 chưa có builder.
- [WellKnownController.java](backend/auth/src/main/java/vn/fpt/agentx/auth/controller/WellKnownController.java) — security.txt cho responsible disclosure
- [SecurityEventService.java](backend/auth/src/main/java/vn/fpt/agentx/auth/service/SecurityEventService.java) — async log với `@Transactional(REQUIRES_NEW)`, fire-and-forget từ MDC + SecurityContext

**Compliance docs** ([docs/compliance.md](docs/compliance.md)):
- Luật ANM 2018 + NĐ 13/2023 (PII)
- Audit retention: audit_log 12 tháng, auth_audit_log 24 tháng, security_event 24 tháng
- STRIDE threat model
- Pen-test scope + severity rubric + SLA
- Hardening checklist phase 9 + 9.5
- Incident response runbook (containment → eradication → recovery)
- Data classification: Public / Internal / Confidential / Restricted (PII)

**Pen-test prep**:
- [scripts/security/zap-scan.sh](scripts/security/zap-scan.sh) — Docker wrapper OWASP ZAP. 3 mode: `baseline` (passive, prod-safe), `full` (active, dev only), `api` (OpenAPI spec)
- [scripts/security/README.md](scripts/security/README.md) — checklist trước release: dep-check pass, ZAP baseline 0 High, CSP verified, rate limit functional
- k6 scenario mới `enterprise`: 200 VU × 30 phút sustain (xem [scripts/perf/k6-smoke.js](scripts/perf/k6-smoke.js))

**FE**:
- `/settings/auth-providers` list (badge type SAML/LDAP/OIDC/LOCAL với color-coded) + Test button
- `/settings/auth-providers/new|:id/edit` — form điều kiện theo `providerType`. Cert/password ẩn khi edit (placeholder "đã có"), nhập mới để override
- `/settings/security-events` — log table với severity icon (INFO/WARNING/ERROR/CRITICAL), polling 30s
- Sidebar: "SSO / LDAP" + "Security log" (cần permission tương ứng)

**Migration path Phase 9.5**:
1. SSO SAML: thêm dep `spring-security-saml2-service-provider`, dynamic `RelyingPartyRegistration` từ bảng `auth_provider` (provider_type=SAML, enabled=true)
2. LDAP: thêm dep `ldaptive` hoặc `spring-security-ldap`, `LdapContextSource` từ `auth_provider` (provider_type=LDAP). Quartz job sync user định kỳ theo `ldap_sync_cron`
3. Vault: thêm dep `spring-cloud-vault-config`, migrate field encrypted (`mfa_secret_encrypted`, `ldap_bind_password`, `discovery_credential.encrypted_value`, `itsm_config.auth_token`, etc.) sang Vault KV v2 path `secret/agentx/{type}/{id}`
4. httpOnly cookie + CSRF: rework FE axios interceptor + BE login response — set cookie thay vì trả token trong body. Add CSRF endpoint
5. RS256 JWT + key rotation qua Vault transit
6. Argon2id thay BCrypt nếu CPU prod cho phép

## Tests + perf

- **[RateLimitIntegrationTest.java](backend/api/src/test/java/vn/fpt/agentx/RateLimitIntegrationTest.java)**: verify 429 + `Retry-After` header + messageKey sau khi vượt capacity. Unit test SlidingWindowRateLimiter.
- **[Phase2CiTypesIntegrationTest.java](backend/api/src/test/java/vn/fpt/agentx/Phase2CiTypesIntegrationTest.java)**: CRUD lifecycle cho Network Device, SSL Certificate (+expiring), Software License (+seatsAvailable + dup → 409), Cloud Resource (tagsJson), Storage (DB check constraint), upstream impact endpoint, template endpoint cho cả 5 type.
- **[scripts/perf/k6-smoke.js](scripts/perf/k6-smoke.js)**: 3 scenario `smoke`/`load`/`stress` qua env `SCENARIO`. Threshold list p95 ≤ 500ms, detail p95 ≤ 300ms, login p95 ≤ 1000ms. Khi benchmark thuần, set `RATE_LIMIT_ENABLED=false` để không bị 429.

## Frontend đã scaffold

**Stack**: React 18 + TS + Vite + **react-router-dom** + TanStack Query + Tailwind + i18next + lucide-react.

**Auth flow** ([src/lib/auth/AuthContext.tsx](frontend/src/lib/auth/AuthContext.tsx)):
- Login page (2 step: credentials → MFA OTP nếu cần)
- Token lưu localStorage (pilot — chuyển httpOnly cookie ở phase 9)
- Axios interceptor ([src/lib/api/client.ts](frontend/src/lib/api/client.ts)) tự refresh access token khi gặp 401, queue concurrent requests trong khi refresh
- `ProtectedRoute` redirect `/login` nếu chưa auth; redirect `/profile/change-password` nếu `mustChangePassword`

**Layout**: `AppShell` (Sidebar nav + Header với LanguageSwitcher + Logout). i18n switch lưu vào `agentx-locale` localStorage.

## Day-1 dev commands

```bash
docker compose up -d                                # Postgres + Redis
cd backend && mvn clean install && mvn spring-boot:run -pl api   # localhost:8080
cd frontend && npm install && npm run dev           # localhost:5173
# Login: admin / ChangeMe@123 → đổi password → dashboard
```
