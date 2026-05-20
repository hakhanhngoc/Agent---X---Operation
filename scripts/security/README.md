# Security scan scripts

## OWASP ZAP

[zap-scan.sh](zap-scan.sh) — wrapper Docker để chạy 3 mode:

| Mode | Mục đích | Thời gian | Tác động |
|---|---|---|---|
| `baseline` | Passive scan — chỉ phân tích response, không gửi attack payload | ~5 phút | An toàn cho prod |
| `full`     | Active scan với attack payload — fuzz form, SQLi probe, XSS probe | ~30-60 phút | **CHỈ dev/staging** |
| `api`      | API scan dùng OpenAPI spec, focus endpoint | ~15 phút | Trung tính |

### Chạy local

```bash
# BE chạy ở localhost:8080
cd scripts/security
chmod +x zap-scan.sh

# Quick baseline
TARGET=http://host.docker.internal:8080 ./zap-scan.sh baseline

# API scan với OpenAPI doc
TARGET=http://host.docker.internal:8080 ./zap-scan.sh api

# Full scan (cẩn thận!)
TARGET=http://host.docker.internal:8080 ./zap-scan.sh full
```

Report HTML mở bằng browser, xếp finding theo severity High/Medium/Low.

### Integrate CI

GitHub Actions workflow `.github/workflows/security.yml` (chưa add) sẽ chạy `baseline` mỗi
PR + `full` mỗi lần merge vào `main`. Fail build nếu có High/Critical.

## Burp Suite

Pen-tester chạy Burp Suite Pro manual cho:
- IDOR — đổi `{ciId}` trong URL sau khi auth bằng user khác
- Race condition — concurrent POST /relationships
- Excel import edge case — JSON injection, formula injection (`=cmd|...`)
- JWT confusion — đổi alg=none, đổi `kid`
- MFA bypass — replay challenge token, brute-force OTP

Findings nhập vào `docs/pentest-{YYYY-Q}.md` (template chưa add — phase 9.5).

## SAST + dependency scan

- Backend: `mvn -P security-scan verify` (chạy mỗi PR qua CI). Fail nếu CVSS ≥ 7.0.
- Frontend: `npm run audit` (high+, prod deps).

## Manual checklist

Chạy trước mỗi release production:

- [ ] `mvn -P security-scan verify` pass
- [ ] `npm run audit` pass
- [ ] `./zap-scan.sh baseline` 0 High/Critical
- [ ] CSP header verified: `curl -I https://app/api/v1/health | grep -i csp`
- [ ] Rate limit hoạt động: `for i in {1..15}; do curl -X POST .../auth/login; done` → 429 sau lần thứ 10
- [ ] /.well-known/security.txt response 200 với contact email
- [ ] Audit log có row mới khi tạo/sửa/xóa CI
- [ ] MFA bắt buộc cho ADMIN khi login
