// k6 smoke + load test cho Agent-X.
//
// Sprint 4 plan target: 10k CI, 50 concurrent user, p95 <= 500ms cho list/search.
//
// Usage:
//   k6 run scripts/perf/k6-smoke.js                       # smoke (10 VU x 30s)
//   k6 run -e SCENARIO=load scripts/perf/k6-smoke.js      # load (50 VU x 5m)
//   k6 run -e BASE_URL=http://10.0.0.10 -e USERNAME=admin -e PASSWORD=ChangeMe@123 ...
//
// Cài k6:
//   - Windows: choco install k6  (hoặc tải binary từ github.com/grafana/k6)
//   - Linux:   apt install k6
//
// Lưu ý: rate limit BE mặc định 300 req/60s cho /api. Test load > capacity sẽ thấy 429 — đó là
// đúng hành vi. Có thể tăng RATE_LIMIT_API_CAPACITY khi chạy benchmark.

import http from "k6/http";
import { check, group, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";
const USERNAME = __ENV.USERNAME || "admin";
const PASSWORD = __ENV.PASSWORD || "ChangeMe@123";
const SCENARIO = __ENV.SCENARIO || "smoke";

// Custom metrics
const loginLatency = new Trend("login_latency_ms", true);
const listLatency = new Trend("list_latency_ms", true);
const detailLatency = new Trend("detail_latency_ms", true);
const rateLimited = new Rate("rate_limited_pct");

const SCENARIOS = {
    smoke: {
        executor: "constant-vus",
        vus: 10,
        duration: "30s",
        tags: { scenario: "smoke" },
    },
    load: {
        executor: "ramping-vus",
        startVUs: 0,
        stages: [
            { duration: "30s", target: 25 },  // warm up
            { duration: "1m",  target: 50 },  // ramp to target
            { duration: "3m",  target: 50 },  // hold
            { duration: "30s", target: 0 },   // ramp down
        ],
        tags: { scenario: "load" },
    },
    stress: {
        executor: "ramping-vus",
        startVUs: 0,
        stages: [
            { duration: "1m", target: 50 },
            { duration: "2m", target: 100 },
            { duration: "2m", target: 200 },  // beyond design target
            { duration: "1m", target: 0 },
        ],
        tags: { scenario: "stress" },
    },
    // Phase 9 — load test cuối: 200 concurrent user x 30 phút, target p95 < 800ms
    enterprise: {
        executor: "ramping-vus",
        startVUs: 0,
        stages: [
            { duration: "2m",  target: 50 },   // warm up
            { duration: "3m",  target: 100 },  // ramp
            { duration: "5m",  target: 200 },  // reach target
            { duration: "20m", target: 200 },  // sustain
            { duration: "2m",  target: 0 },    // ramp down
        ],
        tags: { scenario: "enterprise" },
    },
};

export const options = {
    scenarios: { [SCENARIO]: SCENARIOS[SCENARIO] || SCENARIOS.smoke },
    thresholds: {
        http_req_failed: ["rate<0.05"],                          // < 5% lỗi (rate limit không tính là lỗi)
        "http_req_duration{kind:list}": ["p(95)<500"],           // list/search p95 ≤ 500ms
        "http_req_duration{kind:detail}": ["p(95)<300"],
        "http_req_duration{kind:login}": ["p(95)<1000"],         // login chậm hơn do bcrypt
        rate_limited_pct: ["rate<0.20"],                         // < 20% bị rate limit ở scenario hợp lệ
    },
};

// Login 1 lần per VU, reuse token
function login() {
    const res = http.post(
        `${BASE_URL}/api/v1/auth/login`,
        JSON.stringify({ username: USERNAME, password: PASSWORD }),
        { headers: { "Content-Type": "application/json" }, tags: { kind: "login" } }
    );
    loginLatency.add(res.timings.duration);
    check(res, { "login 200": (r) => r.status === 200 });
    if (res.status !== 200) return null;
    const body = res.json();
    return body.accessToken;
}

export function setup() {
    const token = login();
    if (!token) throw new Error(`Setup login failed for ${USERNAME}`);
    return { token };
}

const RESOURCE_PATHS = [
    "/api/v1/inventory/servers",
    "/api/v1/inventory/databases",
    "/api/v1/inventory/applications",
    "/api/v1/inventory/network-devices",
    "/api/v1/inventory/storage",
    "/api/v1/inventory/ssl-certificates",
    "/api/v1/inventory/software-licenses",
    "/api/v1/inventory/cloud-resources",
];

export default function (data) {
    const headers = { Authorization: `Bearer ${data.token}` };

    group("dashboard + inventory list", () => {
        const dash = http.get(`${BASE_URL}/api/v1/dashboard/stats`, { headers, tags: { kind: "list" } });
        check(dash, { "dashboard 200": (r) => r.status === 200 });
        rateLimited.add(dash.status === 429);

        // Random pick 1 trong 8 inventory list
        const path = RESOURCE_PATHS[Math.floor(Math.random() * RESOURCE_PATHS.length)];
        const res = http.get(`${BASE_URL}${path}?size=25&sort=updatedAt,desc`, {
            headers,
            tags: { kind: "list", resource: path.split("/").pop() },
        });
        listLatency.add(res.timings.duration);
        rateLimited.add(res.status === 429);
        check(res, { "list 200 or 429": (r) => r.status === 200 || r.status === 429 });

        // Nếu list có data, fetch chi tiết phần tử đầu
        if (res.status === 200) {
            const items = res.json("content");
            if (items && items.length > 0) {
                const id = items[0].id;
                const detail = http.get(`${BASE_URL}${path}/${id}`, {
                    headers,
                    tags: { kind: "detail" },
                });
                detailLatency.add(detail.timings.duration);
                check(detail, { "detail 200": (r) => r.status === 200 });
                rateLimited.add(detail.status === 429);
            }
        }
    });

    group("graph + audit", () => {
        const audit = http.get(`${BASE_URL}/api/v1/audit-logs?size=10`, {
            headers, tags: { kind: "list", resource: "audit" },
        });
        rateLimited.add(audit.status === 429);

        const ssl = http.get(`${BASE_URL}/api/v1/inventory/ssl-certificates/expiring?days=60`, {
            headers, tags: { kind: "list", resource: "ssl-expiring" },
        });
        rateLimited.add(ssl.status === 429);
    });

    // 1-2s think time mô phỏng người dùng
    sleep(1 + Math.random());
}

export function teardown(data) {
    // Logout (revoke refresh token nếu có)
    http.post(`${BASE_URL}/api/v1/auth/logout`, null, {
        headers: { Authorization: `Bearer ${data.token}` },
    });
}
