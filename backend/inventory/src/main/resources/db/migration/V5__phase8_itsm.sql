-- =============================================================================
-- V5 — Phase 8: ITSM integration (Jira + ServiceNow)
--
-- 1. itsm_config        — config endpoint Jira/ServiceNow
-- 2. ci_ticket_link     — link CI ↔ ticket external
-- 3. ticket_status_history — log status change (từ webhook hoặc poll)
-- 4. permissions mới
-- =============================================================================

-- ---------- 1. itsm_config ----------
CREATE TABLE itsm_config (
    id              BIGSERIAL    PRIMARY KEY,
    code            VARCHAR(64)  NOT NULL UNIQUE,         -- ITSM-JIRA-MAIN, ITSM-SN-PROD
    name            VARCHAR(255) NOT NULL,
    system          VARCHAR(16)  NOT NULL,                -- JIRA, SERVICENOW
    base_url        VARCHAR(512) NOT NULL,
    auth_token      VARCHAR(2048),                        -- Jira API token / SN bearer; encrypted
    username        VARCHAR(255),                         -- Jira: email; SN: username
    password_enc    VARCHAR(512),                         -- SN basic auth (encrypted)
    project_key     VARCHAR(64),                          -- Jira project key hoặc SN table name
    default_issue_type VARCHAR(64),                       -- Jira: "Incident", SN: short_description
    webhook_secret  VARCHAR(255),                         -- HMAC verify cho inbound webhook
    field_mapping   JSONB        NOT NULL DEFAULT '{}'::jsonb,  -- map ci field → external field
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    last_test_at    TIMESTAMP,
    last_test_status VARCHAR(16),                         -- OK, FAILED
    last_test_error TEXT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by      BIGINT       REFERENCES users(id),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by      BIGINT       REFERENCES users(id),
    deleted_at      TIMESTAMP,
    version         BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT chk_itsm_system CHECK (system IN ('JIRA','SERVICENOW'))
);
CREATE INDEX idx_itsm_config_enabled ON itsm_config(enabled) WHERE deleted_at IS NULL;
COMMENT ON TABLE itsm_config IS 'Phase 8 — config Jira/ServiceNow endpoint';

-- ---------- 2. ci_ticket_link ----------
CREATE TABLE ci_ticket_link (
    id              BIGSERIAL    PRIMARY KEY,
    ci_id           BIGINT       REFERENCES ci(id) ON DELETE CASCADE,
    config_id       BIGINT       NOT NULL REFERENCES itsm_config(id) ON DELETE CASCADE,
    external_id     VARCHAR(64)  NOT NULL,                -- Jira key "INC-123" hoặc SN sys_id
    external_url    VARCHAR(1024),                        -- link tới ticket
    title           VARCHAR(500),
    status          VARCHAR(64),                          -- raw status từ external
    status_category VARCHAR(32),                          -- OPEN, IN_PROGRESS, RESOLVED, CLOSED, UNKNOWN
    priority        VARCHAR(32),
    assignee        VARCHAR(255),
    reporter        VARCHAR(255),
    issue_type      VARCHAR(64),
    opened_at       TIMESTAMP,
    closed_at       TIMESTAMP,
    last_synced_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    raw_payload     JSONB,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by      BIGINT       REFERENCES users(id),
    deleted_at      TIMESTAMP,
    CONSTRAINT uk_ci_ticket UNIQUE (config_id, external_id),
    CONSTRAINT chk_ticket_status_category
        CHECK (status_category IS NULL OR status_category IN ('OPEN','IN_PROGRESS','RESOLVED','CLOSED','UNKNOWN'))
);
CREATE INDEX idx_ci_ticket_ci         ON ci_ticket_link(ci_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_ticket_status_cat ON ci_ticket_link(status_category) WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_ticket_external   ON ci_ticket_link(config_id, external_id);

-- ---------- 3. ticket_status_history ----------
CREATE TABLE ticket_status_history (
    id              BIGSERIAL    PRIMARY KEY,
    link_id         BIGINT       NOT NULL REFERENCES ci_ticket_link(id) ON DELETE CASCADE,
    from_status     VARCHAR(64),
    to_status       VARCHAR(64)  NOT NULL,
    changed_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    source          VARCHAR(16)  NOT NULL DEFAULT 'WEBHOOK', -- WEBHOOK, POLL, MANUAL
    CONSTRAINT chk_ticket_history_source CHECK (source IN ('WEBHOOK','POLL','MANUAL'))
);
CREATE INDEX idx_ticket_history_link ON ticket_status_history(link_id, changed_at DESC);

-- ---------- 4. permissions ----------
INSERT INTO permission (code, description) VALUES
    ('itsm.read',          'Xem ticket link với CI'),
    ('itsm.create_ticket', 'Tạo ticket mới từ CMDB'),
    ('itsm.admin',         'Quản lý ITSM config + webhook secret');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'ADMIN' AND p.code IN ('itsm.read','itsm.create_ticket','itsm.admin');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'OWNER' AND p.code IN ('itsm.read','itsm.create_ticket');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'VIEWER' AND p.code = 'itsm.read';
