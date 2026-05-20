# Compliance & Security baseline — Agent-X Operation

Phiên bản: Phase 9 baseline (post-pilot).
Người chịu trách nhiệm: FPT IT Security Team (`security@fpt.com`).

## 1. Phạm vi tuân thủ

Hệ thống Agent-X Operation lưu trữ dữ liệu cấu hình hạ tầng (CMDB) + credential probe + ticket
ITSM. Phạm vi tuân thủ chính:

| Khung pháp lý | Mục đích | Áp dụng |
|---|---|---|
| **Luật ANM Việt Nam 2018** | Bảo mật dữ liệu cá nhân + log truy cập | Audit log retention ≥ 12 tháng |
| **Nghị định 13/2023/NĐ-CP** | Bảo vệ dữ liệu cá nhân | Phân biệt PII vs non-PII; right-to-erasure cho user |
| **OWASP Top 10 (2021)** | Web application security baseline | Pen-test gate |
| **CIS PostgreSQL 16 Benchmark** | Database hardening | Áp dụng cho prod DB |

## 2. Audit log retention

- **`audit_log`** (partitioned by month): retain 12 tháng (Luật ANM). Cron job `audit-prune-monthly`
  drop partition cũ hơn 12 tháng.
- **`auth_audit_log`**: retain 24 tháng (login fail + MFA fail → forensic).
- **`security_event`** (Phase 9): retain 24 tháng. Critical events archive to immutable storage
  (Phase 9.5 sẽ thêm WORM bucket trên S3).
- **`incident_event`** + **`ticket_status_history`**: retain ∞ (business record).

## 3. Threat model (STRIDE)

| Threat | Asset | Mitigation |
|---|---|---|
| **Spoofing** | User identity | MFA TOTP (phase 1), SSO SAML 2 (phase 9), httpOnly cookie token (phase 9.5) |
| **Tampering** | CMDB data | All mutations require auth + permission check, audit log every write, optimistic locking via `@Version` |
| **Repudiation** | Admin actions | `auth_audit_log` cho login, `audit_log` cho mutation, `security_event` cho admin-sensitive actions |
| **Information Disclosure** | Credentials (DB/SNMP/SSH/SAML) | Phase 9.5: HashiCorp Vault. Pilot: encrypted column (`mfa_secret_encrypted`) + plaintext placeholder cho probe credential |
| **Denial of Service** | API endpoints | Rate limiter (in-memory sliding window phase 4; Redis cluster phase 9.5). Nginx rate-limit thứ 2 |
| **Elevation of Privilege** | RBAC bypass | `@PreAuthorize` ở mọi controller, ownership check ở service layer, deny-by-default |

## 4. Pen-test scope

### 4.1 In-scope
- Tất cả endpoint dưới `/api/v1/**`
- Login flow: credentials → MFA → token → refresh
- Webhook receivers: `/api/v1/itsm/webhook/{configId}` (HMAC verify)
- File upload: Excel import, discovery FILE_IMPORT (JSON payload)
- WebSocket: `/ws/**`

### 4.2 Out-of-scope (cần thoả thuận riêng)
- Hạ tầng OS (Linux kernel, Docker daemon)
- Postgres + Redis (CIS benchmark riêng)
- FE bundle JS (chỉ test runtime XSS, không decompile bundle)

### 4.3 Approach
- **Automated**: OWASP ZAP active scan + Burp Suite Pro spider (xem [scripts/security/zap-scan.sh](../scripts/security/zap-scan.sh)).
- **Manual**: business logic — IDOR, race condition, batch rollback, MFA bypass, JWT confusion.
- **Dependency**: `mvn -P security-scan verify` + `npm audit` (chạy mỗi PR qua GitHub Actions).
- **Load**: k6 stress 200 concurrent × 30 phút (xem [scripts/perf/k6-smoke.js](../scripts/perf/k6-smoke.js) scenario `stress`).

### 4.4 Severity rubric
| Severity | Định nghĩa | SLA fix |
|---|---|---|
| Critical | RCE, auth bypass, mass data exfil | ≤ 24h |
| High | Privilege escalation, sensitive data exposure | ≤ 7d |
| Medium | XSS, CSRF, info disclosure non-critical | ≤ 30d |
| Low | Best practice deviation, no exploit path | Backlog, fix khi chạm code |

## 5. Hardening checklist (Phase 9 baseline)

- [x] HTTPS only — HSTS `max-age=31536000; includeSubDomains`
- [x] CSP `default-src 'none'` cho backend, FE nginx có CSP riêng cho phép Vite inline (dev)
- [x] X-Frame-Options DENY (Spring Security `frameOptions(deny)`)
- [x] X-Content-Type-Options nosniff (Spring Security default)
- [x] Referrer-Policy `no-referrer`
- [x] Permissions-Policy disable cảm biến browser ([PermissionsPolicyFilter.java](../backend/common/src/main/java/vn/fpt/agentx/common/web/PermissionsPolicyFilter.java))
- [x] CORS allowlist từ config — không wildcard
- [x] Rate limit login (10/60s) + API (300/60s) per IP
- [x] BCrypt cost = 12 (phase 9 cân nhắc Argon2id nếu CPU dư)
- [x] JWT HS256 secret ≥ 32 char (phase 9.5 chuyển RS256 + key rotation qua Vault)
- [x] MFA TOTP cho ADMIN role (cố định trong config `app.mfa.required-roles`)
- [x] Audit log mọi mutation + auth event riêng
- [x] /.well-known/security.txt (RFC 9116) ([WellKnownController.java](../backend/auth/src/main/java/vn/fpt/agentx/auth/controller/WellKnownController.java))
- [x] Dependency scan (OWASP) + npm audit gate CI
- [ ] Phase 9.5: SSO SAML 2 + LDAP sync
- [ ] Phase 9.5: HashiCorp Vault cho secret
- [ ] Phase 9.5: httpOnly cookie + CSRF token thay localStorage
- [ ] Phase 9.5: Pen-test report formal + retest

## 6. Incident response runbook

Khi phát hiện security incident:

1. **Contain** — ADMIN khoá user nghi bị compromise (`/users/{id}` lock), revoke refresh token
   trong Redis (DEL `refresh:*`)
2. **Investigate** — kéo audit log + security_event trong khoảng thời gian nghi ngờ
3. **Communicate** — báo cáo `security@fpt.com` trong vòng 1h; nếu liên quan PII → báo cáo
   theo NĐ 13/2023 trong 72h
4. **Eradicate** — reset password tất cả user nghi compromise (admin reset, force change next
   login)
5. **Recover** — restore DB từ backup gần nhất nếu data corruption (scripts/backup/pg-restore.sh)
6. **Lessons learned** — postmortem trong vòng 7d, action item vào backlog

## 7. Data classification

| Class | Vd field | Storage |
|---|---|---|
| **Public** | resource_type code, environment code | Plaintext, không restrict |
| **Internal** | CI hostname, IP, owner, vendor | Plaintext, role-gated |
| **Confidential** | DB connection string, license key, ITSM auth token | Encrypted column (pilot) / Vault (phase 9.5) |
| **Restricted (PII)** | User email, full name | Plaintext (yêu cầu nghiệp vụ), right-to-erasure qua soft-delete |

PII không export ra file CSV trừ khi có audit trail. Excel export hiện chỉ include username
(không full email).

## 8. Compliance evidence

Sản phẩm tự động sinh các artifact sau cho audit:
- `/api/v1/audit-logs/export` — CSV audit log với filter
- `/api/v1/auth-audit-logs` — login events (admin only)
- `/api/v1/security-events` — Phase 9 security event stream
- OWASP dep-check HTML report ở `backend/target/dependency-check-report.html` (sau `mvn -P security-scan verify`)
- k6 perf report JSON (`k6 run --out json=run.json`)

Quy trình audit định kỳ: hàng quý, ADMIN export 4 artifact trên + threat model review, lưu
vào shared drive theo template `Q{n}-{year}-agentx-compliance.zip`.
