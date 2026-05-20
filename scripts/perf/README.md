# Performance testing

## k6 — smoke / load / stress

[scripts/perf/k6-smoke.js](k6-smoke.js) chạy 3 scenario qua flag `SCENARIO`:

| Scenario | VUs | Duration | Mục tiêu |
|---|---|---|---|
| `smoke`  | 10 | 30s   | Sanity check sau deploy |
| `load`   | ramp 0 → 50 | ~5 phút | Target spec (50 concurrent user) |
| `stress` | ramp 0 → 200 | ~6 phút | Tìm điểm gãy |

### Cài k6
```bash
# Windows (Chocolatey)
choco install k6

# Linux (apt)
sudo gpg -k && sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt update && sudo apt install k6

# Hoặc tải binary thẳng từ github.com/grafana/k6/releases
```

### Chạy
```bash
# Smoke local (mặc định localhost:8080, admin/ChangeMe@123)
k6 run scripts/perf/k6-smoke.js

# Load test
k6 run -e SCENARIO=load scripts/perf/k6-smoke.js

# Custom env
k6 run -e BASE_URL=https://10.0.0.10 -e USERNAME=admin -e PASSWORD=*** \
       -e SCENARIO=load scripts/perf/k6-smoke.js
```

### Thresholds (target từ docs/plan.md Sprint 4)

| Metric | Threshold | Lý do |
|---|---|---|
| `http_req_duration{kind:list}` p95 | < 500ms | Spec yêu cầu list/search ≤ 500ms |
| `http_req_duration{kind:detail}` p95 | < 300ms | Detail nhanh hơn (single row) |
| `http_req_duration{kind:login}` p95 | < 1000ms | Login chậm hơn do bcrypt cost=12 |
| `http_req_failed` rate | < 5% | Lỗi thực sự (không gồm 429) |
| `rate_limited_pct` | < 20% | Nếu > 20% phải tăng `RATE_LIMIT_API_CAPACITY` |

### Đối chiếu pilot target

- **10k CI / 50 concurrent**: cần seed data trước. Bật `app.demo-data.enabled=true` (đã có
  [DemoDataSeeder](../../backend/api/src/main/java/vn/fpt/agentx/api/seed/DemoDataSeeder.java))
  hoặc import qua Excel.
- **Rate limit khi benchmark**: production capacity 300/60s/IP. k6 chạy từ 1 IP nên dễ chạm trần.
  Khi đo throughput thuần, set `RATE_LIMIT_ENABLED=false` ở env.

### Xuất kết quả

```bash
# JSON output để parse / dashboard hóa
k6 run --out json=run.json scripts/perf/k6-smoke.js

# InfluxDB / Grafana Cloud (production)
k6 run --out influxdb=http://influx:8086/k6 scripts/perf/k6-smoke.js
```

## Đo nhanh tay với curl

```bash
# Hot endpoint
ab -n 1000 -c 20 -H "Authorization: Bearer $TOK" http://localhost:8080/api/v1/inventory/servers

# Rate limit check (dự kiến: hit 429 sau ~10 req)
for i in {1..15}; do
  curl -s -o /dev/null -w "%{http_code} " http://localhost:8080/api/v1/auth/login \
       -X POST -H 'Content-Type: application/json' \
       -d '{"username":"x","password":"x"}'
done
```
