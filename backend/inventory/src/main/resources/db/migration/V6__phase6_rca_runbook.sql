-- =============================================================================
-- V6 — Phase 6: RCA rule-based + Runbook library
--
-- 1. incident             — sự cố cần điều tra
-- 2. incident_suspect     — CI nghi ngờ là nguyên nhân (output của rule engine)
-- 3. incident_event       — timeline mỗi incident (comment, status change, suspect added)
-- 4. rca_rule             — luật suy luận (DSL JSON)
-- 5. runbook              — markdown runbook library
-- =============================================================================

-- ---------- 1. RUNBOOK (tạo trước vì rca_rule + incident_suspect tham chiếu) ----------
CREATE TABLE runbook (
    id                        BIGSERIAL    PRIMARY KEY,
    code                      VARCHAR(64)  NOT NULL UNIQUE,
    title                     VARCHAR(512) NOT NULL,
    body                      TEXT         NOT NULL,
    tags                      TEXT[],
    applies_to_resource_type  VARCHAR(32),
    created_at                TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by                BIGINT       REFERENCES users(id),
    updated_at                TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by                BIGINT       REFERENCES users(id),
    deleted_at                TIMESTAMP,
    version                   BIGINT       NOT NULL DEFAULT 0
);
CREATE INDEX idx_runbook_resource_type ON runbook(applies_to_resource_type) WHERE deleted_at IS NULL;
CREATE INDEX idx_runbook_tags          ON runbook USING gin(tags) WHERE deleted_at IS NULL;
COMMENT ON TABLE runbook IS 'Phase 6 — markdown runbook library, link với rule và suspect';

-- ---------- 2. RCA RULE ----------
CREATE TABLE rca_rule (
    id                    BIGSERIAL    PRIMARY KEY,
    code                  VARCHAR(64)  NOT NULL UNIQUE,
    name                  VARCHAR(255) NOT NULL,
    description           TEXT,
    enabled               BOOLEAN      NOT NULL DEFAULT TRUE,
    priority              INT          NOT NULL DEFAULT 100,
    -- WHEN predicates (NULL = wildcard match)
    when_event_type       VARCHAR(64),       -- 'CI_HEALTH_DOWN', '*'
    when_severity         VARCHAR(16),       -- ERROR / WARNING / INFO
    when_resource_type    VARCHAR(32),       -- SERVER / DATABASE / ...
    when_tag              VARCHAR(128),      -- CI có tag này
    -- THEN action
    then_suspect_strategy VARCHAR(32) NOT NULL,  -- SELF / UPSTREAM / DOWNSTREAM / TAG_MATCH / SAME_DC
    then_weight           INT         NOT NULL DEFAULT 50,
    then_max_depth        INT         NOT NULL DEFAULT 3,
    then_runbook_id       BIGINT      REFERENCES runbook(id),
    created_at            TIMESTAMP   NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_rca_strategy CHECK (then_suspect_strategy IN ('SELF','UPSTREAM','DOWNSTREAM','TAG_MATCH','SAME_DC'))
);
CREATE INDEX idx_rca_rule_enabled ON rca_rule(enabled, priority);

-- ---------- 3. INCIDENT ----------
CREATE TABLE incident (
    id            BIGSERIAL    PRIMARY KEY,
    code          VARCHAR(64)  NOT NULL UNIQUE,        -- INC-2026-0001
    title         VARCHAR(512) NOT NULL,
    description   TEXT,
    severity      VARCHAR(16)  NOT NULL,               -- ERROR / WARNING / INFO
    status        VARCHAR(16)  NOT NULL DEFAULT 'OPEN', -- OPEN / INVESTIGATING / RESOLVED / CLOSED
    source        VARCHAR(32)  NOT NULL,               -- MANUAL / MONITORING / TICKET
    source_ref    VARCHAR(255),                        -- external_id (ticket key, alert id)
    ci_id         BIGINT       REFERENCES ci(id),      -- CI khởi sự cố (nullable)
    opened_at     TIMESTAMP    NOT NULL DEFAULT NOW(),
    opened_by     BIGINT       REFERENCES users(id),
    closed_at     TIMESTAMP,
    closed_by     BIGINT       REFERENCES users(id),
    resolution    TEXT,
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    version       BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT chk_inc_severity CHECK (severity IN ('ERROR','WARNING','INFO')),
    CONSTRAINT chk_inc_status   CHECK (status   IN ('OPEN','INVESTIGATING','RESOLVED','CLOSED')),
    CONSTRAINT chk_inc_source   CHECK (source   IN ('MANUAL','MONITORING','TICKET'))
);
CREATE INDEX idx_incident_status   ON incident(status, opened_at DESC);
CREATE INDEX idx_incident_ci       ON incident(ci_id) WHERE ci_id IS NOT NULL;
CREATE INDEX idx_incident_source   ON incident(source, source_ref);
CREATE INDEX idx_incident_severity ON incident(severity, opened_at DESC);

-- ---------- 4. INCIDENT SUSPECT ----------
CREATE TABLE incident_suspect (
    id            BIGSERIAL    PRIMARY KEY,
    incident_id   BIGINT       NOT NULL REFERENCES incident(id) ON DELETE CASCADE,
    ci_id         BIGINT       NOT NULL REFERENCES ci(id),
    score         INT          NOT NULL,
    reason        TEXT,
    rule_code     VARCHAR(64),
    runbook_id    BIGINT       REFERENCES runbook(id),
    depth         INT          NOT NULL DEFAULT 0,
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_suspect UNIQUE (incident_id, ci_id, rule_code)
);
CREATE INDEX idx_suspect_incident ON incident_suspect(incident_id, score DESC);

-- ---------- 5. INCIDENT EVENT (timeline) ----------
CREATE TABLE incident_event (
    id            BIGSERIAL    PRIMARY KEY,
    incident_id   BIGINT       NOT NULL REFERENCES incident(id) ON DELETE CASCADE,
    type          VARCHAR(32)  NOT NULL,    -- OPENED, COMMENT, STATUS_CHANGE, SUSPECT_ADDED, RUNBOOK_APPLIED, RESOLVED, CLOSED
    message       TEXT,
    metadata      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    occurred_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    occurred_by   BIGINT       REFERENCES users(id),
    CONSTRAINT chk_inc_event_type CHECK (type IN ('OPENED','COMMENT','STATUS_CHANGE','SUSPECT_ADDED','RUNBOOK_APPLIED','RESOLVED','CLOSED','REOPENED'))
);
CREATE INDEX idx_incident_event ON incident_event(incident_id, occurred_at DESC);

-- ---------- 6. PERMISSIONS ----------
INSERT INTO permission (code, description) VALUES
    ('incident.read',   'Xem incident'),
    ('incident.write',  'Tạo/sửa/comment incident'),
    ('incident.close',  'Đóng/resolve incident'),
    ('rca.admin',       'Quản lý RCA rule'),
    ('runbook.read',    'Xem runbook'),
    ('runbook.write',   'Tạo/sửa runbook'),
    ('runbook.delete',  'Xóa runbook');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'ADMIN' AND p.code IN
    ('incident.read','incident.write','incident.close','rca.admin',
     'runbook.read','runbook.write','runbook.delete');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'OWNER' AND p.code IN
    ('incident.read','incident.write','incident.close','runbook.read');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'VIEWER' AND p.code IN ('incident.read','runbook.read');

-- ---------- 7. SEED RUNBOOKS (starter set) ----------
INSERT INTO runbook (code, title, body, tags, applies_to_resource_type) VALUES
    ('RB-SERVER-DOWN',
     'Server không phản hồi — checklist',
     E'## Bước 1 — Verify\n- SSH thử vào máy\n- Ping IP từ jumphost\n- Check console qua iLO/iDRAC nếu là physical\n\n## Bước 2 — Power state\n- Hypervisor: kiểm VM trạng thái Running/Stopped\n- Physical: check power LED + UPS\n\n## Bước 3 — Boot diag\n- `dmesg` last 100 lines\n- `journalctl -p err -b` để xem error trong boot\n- `df -h` check disk full\n\n## Bước 4 — Recover\n- Reboot mềm trước, nếu không vào được mới hard reset\n- Sau khi up, restart các service phụ thuộc',
     ARRAY['server','down','infra'], 'SERVER'),

    ('RB-DB-SLOW',
     'Database chậm — checklist',
     E'## Bước 1 — Connection pool\n- Số connection hiện tại: `SELECT count(*) FROM pg_stat_activity;`\n- Có vượt `max_connections` không?\n\n## Bước 2 — Slow query\n- Bật `log_min_duration_statement = 1000` (1s)\n- Check `pg_stat_statements` top 10\n- `EXPLAIN ANALYZE` query nghi ngờ\n\n## Bước 3 — Locking\n- `SELECT * FROM pg_locks WHERE NOT granted;`\n- Kill blocking query nếu cần: `SELECT pg_terminate_backend(pid)`\n\n## Bước 4 — Storage\n- Disk I/O: `iostat -x 1 5`\n- Disk full: `df -h`\n- Vacuum: `vacuumdb --analyze -d $DBNAME`',
     ARRAY['database','performance'], 'DATABASE'),

    ('RB-SSL-EXPIRED',
     'SSL certificate hết hạn — renew',
     E'## Bước 1 — Verify\n- `openssl s_client -connect host:443 < /dev/null | openssl x509 -noout -dates`\n- Check expiry date so với current\n\n## Bước 2 — Renew (Let''s Encrypt)\n- `certbot renew --dry-run` trước\n- `certbot renew` nếu OK\n- Reload nginx: `nginx -s reload`\n\n## Bước 3 — Renew (commercial CA)\n- Sinh CSR mới: `openssl req -new -key existing.key -out new.csr`\n- Submit lên CA portal\n- Download cert + chain → deploy vào nginx/load balancer\n\n## Bước 4 — Verify lại\n- `curl -vI https://host/ 2>&1 | grep expire`\n- Update entry trong CMDB',
     ARRAY['ssl','security'], 'SSL_CERTIFICATE'),

    ('RB-APP-DOWN',
     'Application không response',
     E'## Bước 1 — Tier check\n- Health endpoint trả gì? `curl -v http://app/health`\n- LB status: backend UP/DOWN?\n\n## Bước 2 — App layer\n- Log mới nhất: `tail -200 /var/log/app/error.log`\n- Process running? `ps aux | grep app`\n- Restart: `systemctl restart app`\n\n## Bước 3 — Dependencies\n- DB connection OK?\n- Cache (Redis) reachable?\n- Downstream API healthy?\n\n## Bước 4 — Resource\n- CPU/RAM: `top` hoặc Grafana board\n- Disk: `df -h`\n- File handles: `ls /proc/$PID/fd | wc -l`',
     ARRAY['application','down'], 'APPLICATION');

-- ---------- 8. SEED RCA RULES ----------
INSERT INTO rca_rule (code, name, description, when_event_type, then_suspect_strategy, then_weight, priority, then_runbook_id)
VALUES
    ('R-SELF', 'CI nguồn luôn là suspect đầu tiên', 'Mọi incident — CI khởi sự cố luôn là suspect chính',
     '*', 'SELF', 100, 10, NULL),

    ('R-UPSTREAM-HEALTH', 'Phụ thuộc upstream khi CI down', 'Khi 1 CI down — các CI nó phụ thuộc cũng có thể là root cause',
     'CI_HEALTH_DOWN', 'UPSTREAM', 80, 20, NULL),

    ('R-DOWNSTREAM-HEALTH', 'Impact zone downstream', 'CI bị ảnh hưởng (impact zone) — không phải root cause, dùng để communication',
     'CI_HEALTH_DOWN', 'DOWNSTREAM', 30, 30, NULL),

    ('R-SSL-EXPIRED-RUNBOOK', 'SSL hết hạn — gợi ý renew runbook', 'SSL expired/expiring → suspect SELF + runbook renew',
     'SSL_EXPIRED', 'SELF', 90, 15,
     (SELECT id FROM runbook WHERE code = 'RB-SSL-EXPIRED'));

-- Update R-SELF cho health down: link runbook tương ứng resource_type
-- (FE/service có thể tự resolve runbook qua applies_to_resource_type — tạm để NULL)

-- ---------- 9. SEED DEFAULT SUBSCRIPTION CHO INCIDENT EVENTS ----------
-- Khi có user mới, SubscriptionService đã seed (*, INBOX, true) → bắt mọi event mới
-- Phase 6 events: INCIDENT_OPENED, INCIDENT_RESOLVED, INCIDENT_ASSIGNED — qua wildcard.

COMMENT ON TABLE incident         IS 'Phase 6 — incident lifecycle + RCA';
COMMENT ON TABLE incident_suspect IS 'Phase 6 — output của rule engine, ranked theo score';
COMMENT ON TABLE incident_event   IS 'Phase 6 — timeline tất cả thay đổi của 1 incident';
COMMENT ON TABLE rca_rule         IS 'Phase 6 — DSL rule, evaluate khi incident mở';
