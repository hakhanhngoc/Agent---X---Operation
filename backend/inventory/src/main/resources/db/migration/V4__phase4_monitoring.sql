-- =============================================================================
-- V4 — Phase 4: Monitoring integration
--
-- 1. monitoring_source        — config nguồn monitoring (Zabbix / Prometheus / ...)
-- 2. ci_monitoring_link       — map 1 CI <-> 1+ monitoring source (external_ref)
-- 3. ci_health_snapshot       — health gần nhất per (ci × source), upserted by sync
-- 4. permissions mới
-- =============================================================================

-- ---------- 1. monitoring_source ----------
CREATE TABLE monitoring_source (
    id              BIGSERIAL    PRIMARY KEY,
    code            VARCHAR(64)  NOT NULL UNIQUE,           -- MON-ZBX-PROD, MON-PROM-MAIN
    name            VARCHAR(255) NOT NULL,
    type            VARCHAR(16)  NOT NULL,                  -- ZABBIX, PROMETHEUS
    base_url        VARCHAR(512) NOT NULL,
    auth_token      VARCHAR(512),                           -- encrypted; Zabbix dùng API token, Prom HTTP basic/bearer
    username        VARCHAR(128),                           -- optional
    password_enc    VARCHAR(512),                           -- encrypted, optional
    timeout_ms      INT          NOT NULL DEFAULT 5000,
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    poll_interval_seconds INT    NOT NULL DEFAULT 60,
    extra_config    JSONB        NOT NULL DEFAULT '{}'::jsonb, -- vd: { "skipTlsVerify": true }
    last_poll_at    TIMESTAMP,
    last_poll_status VARCHAR(16),                           -- OK, FAILED, UNKNOWN
    last_poll_error TEXT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by      BIGINT       REFERENCES users(id),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by      BIGINT       REFERENCES users(id),
    deleted_at      TIMESTAMP,
    version         BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT chk_mon_type CHECK (type IN ('ZABBIX','PROMETHEUS'))
);
CREATE INDEX idx_mon_source_enabled ON monitoring_source(enabled) WHERE deleted_at IS NULL;
COMMENT ON TABLE monitoring_source IS 'Phase 4 — config endpoint Zabbix/Prometheus';

-- ---------- 2. ci_monitoring_link ----------
CREATE TABLE ci_monitoring_link (
    id              BIGSERIAL    PRIMARY KEY,
    ci_id           BIGINT       NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
    source_id       BIGINT       NOT NULL REFERENCES monitoring_source(id) ON DELETE CASCADE,
    external_ref    VARCHAR(255) NOT NULL,                  -- Zabbix hostid / Prometheus instance label / job-instance
    auto_matched    BOOLEAN      NOT NULL DEFAULT FALSE,    -- TRUE = matched by hostname/IP, không phải user link tay
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by      BIGINT       REFERENCES users(id),
    CONSTRAINT uk_ci_mon_link UNIQUE (ci_id, source_id, external_ref)
);
CREATE INDEX idx_ci_mon_ci     ON ci_monitoring_link(ci_id)     WHERE enabled = TRUE;
CREATE INDEX idx_ci_mon_source ON ci_monitoring_link(source_id) WHERE enabled = TRUE;

-- ---------- 3. ci_health_snapshot ----------
-- 1 row per (ci × source) — upsert mỗi lần sync.
CREATE TABLE ci_health_snapshot (
    id              BIGSERIAL    PRIMARY KEY,
    ci_id           BIGINT       NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
    source_id       BIGINT       NOT NULL REFERENCES monitoring_source(id) ON DELETE CASCADE,
    status          VARCHAR(16)  NOT NULL,                  -- UP, DOWN, DEGRADED, UNKNOWN
    severity        VARCHAR(16)  NOT NULL DEFAULT 'INFO',
    message         TEXT,
    metrics         JSONB        NOT NULL DEFAULT '{}'::jsonb,  -- vd: {"cpu":0.6,"mem":0.8,"alerts":["high cpu"]}
    polled_at       TIMESTAMP    NOT NULL DEFAULT NOW(),
    last_changed_at TIMESTAMP    NOT NULL DEFAULT NOW(),    -- chỉ update khi status đổi
    CONSTRAINT uk_health_snapshot UNIQUE (ci_id, source_id),
    CONSTRAINT chk_health_status CHECK (status IN ('UP','DOWN','DEGRADED','UNKNOWN')),
    CONSTRAINT chk_health_severity CHECK (severity IN ('INFO','WARNING','ERROR'))
);
CREATE INDEX idx_health_ci     ON ci_health_snapshot(ci_id);
CREATE INDEX idx_health_status ON ci_health_snapshot(status, polled_at DESC);

-- ---------- 4. permissions ----------
INSERT INTO permission (code, description) VALUES
    ('monitoring.read',  'Xem health của CI'),
    ('monitoring.admin', 'Quản lý monitoring source + link CI');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'ADMIN' AND p.code IN ('monitoring.read','monitoring.admin');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code IN ('VIEWER','OWNER') AND p.code = 'monitoring.read';
