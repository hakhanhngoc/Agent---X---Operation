# Sprint Plan & Roadmap

## Tổng quan

- **Pilot**: 8 tuần (~2 tháng) — Phase 0 + Phase 1 + Phase 2 mini
- **Roadmap đầy đủ**: 12 tháng sau pilot — Phase 2 full → Phase 9
- **Team**: 3 BE (1 senior kiêm DevOps), 2 FE, 1 PM (kiêm BA)
- **Không có**: QA dedicated, UI/UX dedicated, DevOps dedicated, GPU budget

## Pilot — 8 tuần

### Sprint 0 (Tuần 1): Setup & Architecture lock

| Task | Owner | DoD |
|---|---|---|
| Setup Git repo + branch strategy (`main` + `develop` + feature branches) | DevOps/BE-1 | Repo có PR template, CODEOWNERS, .gitignore |
| CI/CD pipeline (build + test + lint, deploy to dev) | DevOps/BE-1 | Pipeline xanh, deploy được dev env |
| Docker Compose dev (Postgres 16, Redis, app, nginx) | DevOps/BE-1 | `docker compose up` khởi động đủ stack |
| Spring Boot multi-module skeleton (parent POM + 9 module) | BE-2 | `mvn clean install` pass, có endpoint health check |
| Flyway baseline migration `V1__init.sql` (lookup + users + role + permission) | BE-3 | DB migrate sạch, seed lookup data + 1 admin user |
| Spring Security skeleton + JWT scaffold (chưa MFA) | BE-3 | Login POC, trả access+refresh token |
| React Vite skeleton + routing + i18n + auth flow | FE-1 | Login page → dashboard placeholder, switch ngôn ngữ vi/en |
| Design system: shadcn/ui components + Tailwind theme | FE-2 | Có Button, Input, Form, Table, Toast, DataTable từ shadcn |
| PM viết user story Phase 1 (chi tiết cho 3 nhóm CI) | PM | BRD/SRS được team review, đủ acceptance criteria |
| Architecture review meeting (review ADRs với stakeholder) | All | ADR-001 đến ADR-010 được lock |

**Risk**: nếu tuần 1 không xong setup → toàn bộ pilot trượt. Tuần 1 không có dependency, có thể parallel hết.

### Sprint 1 (Tuần 2-3): Auth + User Management

| Task | Owner | DoD |
|---|---|---|
| User CRUD + role assignment | BE-3 + FE-1 | Admin tạo/sửa/xóa user, gán role |
| Password policy + lockout + history | BE-3 | Unit test cho từng rule, integration test cho lockout |
| MFA TOTP enrollment + verify flow | BE-3 + FE-1 | Bật MFA, scan QR, login bằng OTP |
| Refresh token rotation + revoke | BE-3 | Test: rotate, revoke, blacklist trong Redis |
| RBAC permission check (`@PreAuthorize` + cache Redis) | BE-3 | Permission lookup ≤ 10ms (p99) |
| Audit log core + `audit_log` partition | BE-2 | Trigger log CREATE/UPDATE/DELETE qua Hibernate listener |
| Auth audit log riêng | BE-2 | Log LOGIN_SUCCESS, LOGIN_FAIL, MFA_FAIL, TOKEN_REFRESH |
| Frontend: auth context, route guard, refresh interceptor | FE-1 | Token tự refresh trước khi hết hạn, 401 → logout |
| Frontend: user management UI | FE-2 | List + create + edit + lock/unlock user |
| Frontend: profile page (change password, toggle MFA, language) | FE-2 | User đổi mật khẩu thành công, bật MFA |

**DoD sprint**: 1 admin có thể đăng nhập với MFA, tạo viewer/owner user, audit log có dữ liệu.

### Sprint 2 (Tuần 4-5): Asset Inventory — Server + Database + Application

| Task | Owner | DoD |
|---|---|---|
| Entity + repository + service cho `Ci` base + `CiServer`, `CiDatabase`, `CiApplication` | BE-2 | JPA inheritance JOINED hoạt động, unit test |
| REST API CRUD (3 nhóm) + DTO + validation | BE-2 | OpenAPI doc đầy đủ, validation error trả về i18n message key |
| Advanced search API: filter + sort + paginate + full-text qua `pg_trgm` | BE-2 | Search ≤ 200ms với 10k record (test data) |
| Tag + tag-CI assignment | BE-2 | Gắn/gỡ tag qua API |
| Excel export (đầy đủ 3 nhóm) qua POI streaming | BE-1 | Export 10k row không OOM, file < 5MB |
| Excel import — pass 1 validation (syntax) | BE-1 | Báo lỗi từng cell, hiển thị đủ error trong report |
| Excel import — pass 2 validation (business) + rollback batch | BE-1 | Lỗi 1 row → toàn batch rollback, không partial commit |
| Import job tracking (`import_job` table + WebSocket progress) | BE-1 | UI thấy progress %, error report download được |
| Frontend: list page cho Server/DB/App (DataTable + filter + paging) | FE-1 | URL state cho filter, share link được |
| Frontend: detail/edit page cho 3 nhóm (form theo type) | FE-2 | Form validation, hiển thị error message i18n |
| Frontend: import wizard (upload + dry-run preview + confirm) | FE-1 | Người dùng thấy lỗi trước khi commit, có thể download error file |
| Frontend: export button → trigger download | FE-2 | Download file Excel có format đẹp |

**DoD sprint**: nhập 1000 row server qua Excel thành công, list/search/edit hoạt động, audit log đầy đủ.

### Sprint 3 (Tuần 6): Asset Inventory hoàn thiện + Dependency cơ bản

| Task | Owner | DoD |
|---|---|---|
| Ownership filter: OWNER role chỉ thấy CI của mình | BE-3 | Test với 2 owner khác nhau, không leak data |
| Bulk operation: bulk tag/untag, bulk change status | BE-2 + FE-1 | Multi-select + action menu |
| CI relationship: entity, API CRUD relationship | BE-2 | Tạo/xóa quan hệ giữa 2 CI, check loop tránh duplicate |
| Impact analysis API (downstream) qua recursive CTE | BE-2 | API trả về tree node + edge cho graph render, ≤ 500ms cho graph 100 node |
| Frontend: graph visualization với Cytoscape.js | FE-2 | Node click → detail, edge label theo type, layout dagre |
| Frontend: "Impact" tab trong detail page | FE-1 | Hiển thị danh sách CI bị ảnh hưởng + graph |

**DoD sprint**: chọn 1 DB → thấy graph các app phụ thuộc → click app → mở detail.

### Sprint 4 (Tuần 7): Hardening

| Task | Owner | DoD |
|---|---|---|
| Performance test: 10k CI, 50 concurrent user (JMeter / k6) | BE-1 | p95 ≤ 500ms cho list/search, ≤ 1s cho import 1k row |
| Security self-review checklist (OWASP Top 10) | BE-3 | Pass tất cả mục, gắn ticket cho mục chưa pass |
| Rate limit + brute force protection production-ready | BE-3 | Test login flood không sập app |
| Dependency scan (mvn dep-check, npm audit) + fix critical | BE-1 | 0 critical, 0 high |
| Backup script + restore drill | DevOps/BE-1 | Restore từ backup hôm qua xong trong < 30 phút |
| Logging chuẩn: JSON log, correlation ID, no PII | BE-2 | Log đi qua Loki, query được theo request_id |
| User documentation (vi + en) | PM + tech writer (nếu có) | Admin guide + user guide cho 3 nhóm CI |

### Sprint 5 (Tuần 8): UAT + Demo + Deploy

| Task | Owner | DoD |
|---|---|---|
| Deploy lên server FPT (staging giống prod) | DevOps/BE-1 | URL truy cập được, HTTPS OK |
| UAT với 1 nhóm pilot (5-10 user thật) | All | Bug log từ UAT, fix critical/major trong sprint |
| Smoke test data thật (~1000 CI mẫu) | All | Không phát hiện bug blocker |
| Demo với stakeholder | PM | Stakeholder sign-off pilot |
| Retrospective + plan Phase 2 | All | Backlog Phase 2 ưu tiên xong |

### Definition of Done — chung cho mọi feature

- [ ] Code có unit test, coverage ≥ 70% cho service layer
- [ ] Integration test cho happy path + 2 edge case
- [ ] OpenAPI doc cập nhật
- [ ] i18n key đủ cả `vi` và `en`
- [ ] Audit log emit đúng action + entity
- [ ] Validation server-side đầy đủ (không tin client)
- [ ] PR review bởi 1 BE/FE khác + 1 lần manual test trên dev env
- [ ] Không có warning mới trong static analysis (SonarQube hoặc SpotBugs)
- [ ] Không có console.error / exception unhandled trên FE
- [ ] Documentation: feature có entry trong user guide hoặc dev wiki

## Roadmap Post-Pilot — 12 tháng

| Phase | Thời gian | Phạm vi chính | Module/Tech mới |
|---|---|---|---|
| **2 full** | 8 tuần | Network Device + Storage + Cloud + License + SSL CRUD; Dependency upstream + multi-hop impact; advanced search nâng cao | thêm bảng cho 5 type CI |
| **3** | 5 tuần | Lifecycle workflow, contract/license/warranty tracking, **notification engine** (email + webhook) | RabbitMQ, outbox pattern, scheduled job (Quartz) |
| **4** | 6 tuần | Monitoring integration: **Zabbix + Prometheus song song**, health widget trên CI detail | Monitoring adapter (Strategy pattern), WebSocket cho real-time, optional TimescaleDB cho metric cache |
| **5** | 6 tuần | Auto-discovery: SNMP scanner (network device), agentless qua SSH/WinRM (server) | Quartz scheduler, SNMP4J, sshd-mina; reconciliation engine |
| **6** | 4 tuần | **RCA rule-based** + runbook library (downgrade từ mức 3 do không có GPU) | DSL rule engine (custom hoặc Drools), markdown editor cho runbook |
| **7** | 3 tuần | Dashboard nâng cao + báo cáo (capacity, cost, expiring, departmental) | Recharts, PDF export (jsPDF hoặc backend qua wkhtmltopdf) |
| **8** | 4 tuần | ITSM integration: Jira REST + ServiceNow REST adapter, ticket link CI ↔ external | Adapter pattern, webhook receiver |
| **9** | 4 tuần | Hardening cuối: SSO SAML, LDAP/AD, HashiCorp Vault integration, pen-test, load test, multi-env config | Spring Security SAML, ldaptive, Vault Java SDK |

**Tổng**: 8 + 5 + 6 + 6 + 4 + 3 + 4 + 4 = **40 tuần** (~10 tháng làm việc, đệm 2 tháng cho regression + buffer = 12 tháng).

## Rủi ro & Mitigation

| Rủi ro | Xác suất | Tác động | Mitigation |
|---|---|---|---|
| **Pilot trượt deadline 2 tháng** | Cao | Cao | Giữ scope nhỏ; cắt feature thay vì delay. Sprint 4-5 có buffer 1 tuần. |
| **Không có QA → bug production** | Cao | Cao | Coverage gate ≥ 70%; manual test checklist mỗi sprint; canary release cho UAT user. |
| **1 BE senior kiêm DevOps quá tải** | Trung bình | Cao | DevOps task tập trung sprint 0; sprint sau giảm tải; tài liệu hóa setup để BE khác làm được. |
| **PM kiêm BA không đủ thời gian viết user story** | Trung bình | Trung bình | Viết user story Phase 1 ngay tuần 1; phase sau viết trước 1 sprint. |
| **Excel import edge case (file lớn, encoding lạ, formula)** | Cao | Trung bình | Test với 10 file mẫu khác nhau ngay sprint 2; limit file size + row count. |
| **Khách hàng yêu cầu thêm scope giữa pilot** | Cao | Cao | Change request → push sang post-pilot; pilot scope đã ký với stakeholder. |
| **Không có GPU → RCA mức 3 không thực hiện được** | Đã xảy ra | Trung bình | Downgrade sang mức 2 rule-based; ghi rõ trong ADR-010; định kỳ review nếu khách hàng cấp GPU sau. |
| **Vendor lock-in Postgres** | Thấp | Thấp | JPA + Flyway portable; tránh Postgres-only feature trừ JSONB + recursive CTE đã được ADR chấp nhận. |

## Cần stakeholder quyết tiếp

1. **Đăng ký domain & cấp SSL cert** cho dev/staging environment (FPT IT support).
2. **Cấp server staging** (8 vCPU / 16GB / 200GB SSD) — sớm tuần 1.
3. **Cấp tài khoản** Git repo (GitLab/GitHub) + CI/CD runner.
4. **Quyết định**: dùng GitLab CI hay GitHub Actions (phụ thuộc hạ tầng FPT).
5. **Quyết định**: SonarQube self-host hay SaaS cho static analysis.
6. **User story Phase 2-3**: PM cần lên trước tuần 6 (cuối Sprint 3) để team không idle.
