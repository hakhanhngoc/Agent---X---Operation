-- =============================================================================
-- V7 — Phase 7: Custom dashboard + Report templates
--
-- 1. dashboard          — bảng dashboard tuỳ biến (system default + user-owned)
-- 2. dashboard_widget   — widget gắn lên dashboard (KPI, list, count_by, ...)
-- 3. report_run         — log mỗi lần generate report
-- =============================================================================

-- ---------- 1. DASHBOARD ----------
CREATE TABLE dashboard (
    id            BIGSERIAL    PRIMARY KEY,
    code          VARCHAR(64)  NOT NULL UNIQUE,
    name          VARCHAR(255) NOT NULL,
    description   TEXT,
    is_system     BOOLEAN      NOT NULL DEFAULT FALSE,    -- không cho xoá
    owner_id      BIGINT       REFERENCES users(id),       -- NULL = shared (xem được bởi tất cả)
    sort_order    INT          NOT NULL DEFAULT 0,
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by    BIGINT       REFERENCES users(id),
    updated_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by    BIGINT       REFERENCES users(id),
    deleted_at    TIMESTAMP,
    version       BIGINT       NOT NULL DEFAULT 0
);
CREATE INDEX idx_dashboard_owner ON dashboard(owner_id) WHERE deleted_at IS NULL;

-- ---------- 2. DASHBOARD WIDGET ----------
CREATE TABLE dashboard_widget (
    id            BIGSERIAL    PRIMARY KEY,
    dashboard_id  BIGINT       NOT NULL REFERENCES dashboard(id) ON DELETE CASCADE,
    widget_type   VARCHAR(32)  NOT NULL,
    title         VARCHAR(255) NOT NULL,
    position      INT          NOT NULL DEFAULT 0,
    cols          INT          NOT NULL DEFAULT 4,         -- grid span 1-12
    rows          INT          NOT NULL DEFAULT 2,
    config        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_widget_type CHECK (widget_type IN
        ('KPI_CARD','COUNT_BY_DIMENSION','EXPIRING_LIST','INCIDENT_LIST','RECENT_ACTIVITY','TEXT_BLOCK')),
    CONSTRAINT chk_widget_cols CHECK (cols BETWEEN 1 AND 12),
    CONSTRAINT chk_widget_rows CHECK (rows BETWEEN 1 AND 12)
);
CREATE INDEX idx_widget_dashboard ON dashboard_widget(dashboard_id, position);

-- ---------- 3. REPORT RUN ----------
CREATE TABLE report_run (
    id              BIGSERIAL    PRIMARY KEY,
    template_code   VARCHAR(64)  NOT NULL,
    name            VARCHAR(255) NOT NULL,
    parameters      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    status          VARCHAR(16)  NOT NULL DEFAULT 'PENDING',  -- PENDING, RUNNING, COMPLETED, FAILED
    started_at      TIMESTAMP,
    completed_at    TIMESTAMP,
    file_url        VARCHAR(512),
    rows_count      INT,
    triggered_by    BIGINT       REFERENCES users(id),
    error_message   TEXT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_report_status CHECK (status IN ('PENDING','RUNNING','COMPLETED','FAILED'))
);
CREATE INDEX idx_report_run_status ON report_run(status, created_at DESC);
CREATE INDEX idx_report_run_user   ON report_run(triggered_by, created_at DESC);

-- ---------- 4. PERMISSIONS ----------
INSERT INTO permission (code, description) VALUES
    ('dashboard.read',  'Xem dashboard'),
    ('dashboard.write', 'Tạo/sửa dashboard cá nhân'),
    ('dashboard.share', 'Tạo dashboard chia sẻ + sửa system dashboard'),
    ('report.run',      'Chạy report'),
    ('report.read',     'Xem lịch sử report');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'ADMIN' AND p.code IN
    ('dashboard.read','dashboard.write','dashboard.share','report.run','report.read');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'OWNER' AND p.code IN
    ('dashboard.read','dashboard.write','report.run','report.read');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'VIEWER' AND p.code IN ('dashboard.read','report.read');

-- ---------- 5. SEED DEFAULT SYSTEM DASHBOARD ----------
INSERT INTO dashboard (code, name, description, is_system, owner_id, sort_order)
VALUES ('SYS-OPS', 'Tổng quan vận hành', 'Dashboard mặc định cho team vận hành', TRUE, NULL, 0);

INSERT INTO dashboard_widget (dashboard_id, widget_type, title, position, cols, rows, config)
SELECT id, 'KPI_CARD', 'Tổng số CI', 0, 3, 1, '{"metric":"ci.total"}'::jsonb FROM dashboard WHERE code = 'SYS-OPS';
INSERT INTO dashboard_widget (dashboard_id, widget_type, title, position, cols, rows, config)
SELECT id, 'KPI_CARD', 'Incident mở', 1, 3, 1, '{"metric":"incident.open"}'::jsonb FROM dashboard WHERE code = 'SYS-OPS';
INSERT INTO dashboard_widget (dashboard_id, widget_type, title, position, cols, rows, config)
SELECT id, 'KPI_CARD', 'SSL sắp hết hạn 60d', 2, 3, 1, '{"metric":"ssl.expiring_60"}'::jsonb FROM dashboard WHERE code = 'SYS-OPS';
INSERT INTO dashboard_widget (dashboard_id, widget_type, title, position, cols, rows, config)
SELECT id, 'KPI_CARD', 'Contract sắp hết hạn 60d', 3, 3, 1, '{"metric":"contract.expiring_60"}'::jsonb FROM dashboard WHERE code = 'SYS-OPS';
INSERT INTO dashboard_widget (dashboard_id, widget_type, title, position, cols, rows, config)
SELECT id, 'COUNT_BY_DIMENSION', 'CI theo trạng thái', 4, 6, 2, '{"dimension":"status"}'::jsonb FROM dashboard WHERE code = 'SYS-OPS';
INSERT INTO dashboard_widget (dashboard_id, widget_type, title, position, cols, rows, config)
SELECT id, 'COUNT_BY_DIMENSION', 'CI theo môi trường', 5, 6, 2, '{"dimension":"environment"}'::jsonb FROM dashboard WHERE code = 'SYS-OPS';
INSERT INTO dashboard_widget (dashboard_id, widget_type, title, position, cols, rows, config)
SELECT id, 'EXPIRING_LIST', 'Sắp hết hạn (90d)', 6, 6, 3, '{"days":90,"types":["ssl","license","contract"]}'::jsonb FROM dashboard WHERE code = 'SYS-OPS';
INSERT INTO dashboard_widget (dashboard_id, widget_type, title, position, cols, rows, config)
SELECT id, 'INCIDENT_LIST', 'Incident gần đây', 7, 6, 3, '{"limit":10,"statusFilter":"OPEN,INVESTIGATING"}'::jsonb FROM dashboard WHERE code = 'SYS-OPS';

COMMENT ON TABLE dashboard         IS 'Phase 7 — custom dashboard';
COMMENT ON TABLE dashboard_widget  IS 'Phase 7 — widget gắn lên dashboard với config JSONB';
COMMENT ON TABLE report_run        IS 'Phase 7 — log mỗi lần generate report';
