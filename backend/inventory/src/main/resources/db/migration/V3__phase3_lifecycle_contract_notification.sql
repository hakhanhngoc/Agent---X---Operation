-- =============================================================================
-- V3 — Phase 3: Lifecycle + Contract + Notification
--
-- 1. ci_lifecycle_event       — log mọi transition status của Ci
-- 2. contract + ci_contract   — vendor contract / warranty, M-M với CI
-- 3. notification_event       — outbox pattern, source of truth
-- 4. notification_delivery    — per-channel attempt state (email/webhook)
-- 5. notification_subscription— user × event_type × channel preferences
-- 6. notification_template    — body templates vi+en (code-defined as default)
-- 7. webhook_endpoint         — webhook destinations (system-level)
-- 8. permissions mới
-- =============================================================================

-- ---------- 1. CI LIFECYCLE EVENT ----------
CREATE TABLE ci_lifecycle_event (
    id              BIGSERIAL    PRIMARY KEY,
    ci_id           BIGINT       NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
    from_status     VARCHAR(32),                          -- NULL nếu là transition đầu tiên (insert)
    to_status       VARCHAR(32)  NOT NULL REFERENCES ci_status(code),
    reason          TEXT,                                  -- mô tả lý do (user nhập)
    occurred_at     TIMESTAMP    NOT NULL DEFAULT NOW(),
    occurred_by     BIGINT       REFERENCES users(id),
    metadata        JSONB        NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX idx_lifecycle_event_ci      ON ci_lifecycle_event(ci_id, occurred_at DESC);
CREATE INDEX idx_lifecycle_event_to      ON ci_lifecycle_event(to_status, occurred_at DESC);
COMMENT ON TABLE ci_lifecycle_event IS 'Phase 3 — log mỗi transition trạng thái CI; phục vụ audit + analytics';

-- ---------- 2. CONTRACT ----------
CREATE TABLE contract (
    id                BIGSERIAL    PRIMARY KEY,
    code              VARCHAR(64)  NOT NULL UNIQUE,            -- CTR-2026-0001
    title             VARCHAR(255) NOT NULL,
    vendor            VARCHAR(255) NOT NULL,
    vendor_contact    VARCHAR(255),
    contract_no       VARCHAR(128),                            -- mã hợp đồng phía vendor
    contract_type     VARCHAR(32)  NOT NULL,                   -- WARRANTY, SUPPORT, MAINTENANCE, LEASE, SLA, LICENSE
    start_date        DATE         NOT NULL,
    end_date          DATE         NOT NULL,
    auto_renew        BOOLEAN      NOT NULL DEFAULT FALSE,
    renewal_notice_days INT        NOT NULL DEFAULT 30,
    value             NUMERIC(15, 2),
    currency          VARCHAR(8)   DEFAULT 'VND',
    payment_terms     VARCHAR(64),                             -- MONTHLY, QUARTERLY, ANNUAL, ONE_TIME
    attachment_url    VARCHAR(512),                            -- link sang file storage (Phase 9 chuyển sang Vault/S3)
    notes             TEXT,
    owner_id          BIGINT       REFERENCES users(id),
    status            VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',  -- ACTIVE, EXPIRED, TERMINATED, DRAFT
    created_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by        BIGINT       REFERENCES users(id),
    updated_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by        BIGINT       REFERENCES users(id),
    deleted_at        TIMESTAMP,
    version           BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT chk_contract_type
        CHECK (contract_type IN ('WARRANTY','SUPPORT','MAINTENANCE','LEASE','SLA','LICENSE','OTHER')),
    CONSTRAINT chk_contract_status
        CHECK (status IN ('DRAFT','ACTIVE','EXPIRED','TERMINATED')),
    CONSTRAINT chk_contract_dates
        CHECK (end_date >= start_date)
);
CREATE INDEX idx_contract_end_date  ON contract(end_date)  WHERE deleted_at IS NULL;
CREATE INDEX idx_contract_vendor    ON contract(vendor)    WHERE deleted_at IS NULL;
CREATE INDEX idx_contract_status    ON contract(status)    WHERE deleted_at IS NULL;
CREATE INDEX idx_contract_owner     ON contract(owner_id)  WHERE deleted_at IS NULL;
COMMENT ON TABLE contract IS 'Phase 3 — hợp đồng (warranty/support/SLA/...) link với 1+ CI';

CREATE TABLE ci_contract (
    contract_id   BIGINT NOT NULL REFERENCES contract(id) ON DELETE CASCADE,
    ci_id         BIGINT NOT NULL REFERENCES ci(id)       ON DELETE CASCADE,
    linked_at     TIMESTAMP NOT NULL DEFAULT NOW(),
    linked_by     BIGINT REFERENCES users(id),
    PRIMARY KEY (contract_id, ci_id)
);
CREATE INDEX idx_ci_contract_ci ON ci_contract(ci_id);

-- ---------- 3. NOTIFICATION EVENT (Outbox) ----------
CREATE TABLE notification_event (
    id              BIGSERIAL    PRIMARY KEY,
    event_type      VARCHAR(64)  NOT NULL,                       -- CI_STATUS_CHANGED, SSL_EXPIRING, etc.
    entity_type     VARCHAR(64),                                 -- ci, contract, ssl_cert, license
    entity_id       VARCHAR(64),                                 -- id ở dạng string để generic
    severity        VARCHAR(16)  NOT NULL DEFAULT 'INFO',        -- INFO, WARNING, ERROR
    payload         JSONB        NOT NULL DEFAULT '{}'::jsonb,   -- data dùng để render template
    occurred_at     TIMESTAMP    NOT NULL DEFAULT NOW(),
    actor_user_id   BIGINT       REFERENCES users(id),
    status          VARCHAR(16)  NOT NULL DEFAULT 'PENDING',     -- PENDING, DISPATCHED, FAILED
    dispatched_at   TIMESTAMP,
    error_message   TEXT,
    CONSTRAINT chk_notif_event_severity
        CHECK (severity IN ('INFO','WARNING','ERROR')),
    CONSTRAINT chk_notif_event_status
        CHECK (status IN ('PENDING','DISPATCHED','FAILED'))
);
CREATE INDEX idx_notif_event_status     ON notification_event(status, occurred_at) WHERE status = 'PENDING';
CREATE INDEX idx_notif_event_type       ON notification_event(event_type, occurred_at DESC);
CREATE INDEX idx_notif_event_entity     ON notification_event(entity_type, entity_id);
COMMENT ON TABLE notification_event IS 'Phase 3 — outbox: source of truth của tất cả event hệ thống';

-- ---------- 4. NOTIFICATION DELIVERY ----------
CREATE TABLE notification_delivery (
    id              BIGSERIAL    PRIMARY KEY,
    event_id        BIGINT       NOT NULL REFERENCES notification_event(id) ON DELETE CASCADE,
    user_id         BIGINT       REFERENCES users(id),           -- NULL nếu webhook system-level
    channel         VARCHAR(16)  NOT NULL,                       -- INBOX, EMAIL, WEBHOOK
    target          VARCHAR(512),                                -- email address hoặc webhook URL
    status          VARCHAR(16)  NOT NULL DEFAULT 'PENDING',     -- PENDING, SENT, FAILED, READ
    attempts        INT          NOT NULL DEFAULT 0,
    sent_at         TIMESTAMP,
    read_at         TIMESTAMP,                                   -- chỉ áp dụng cho INBOX
    last_error      TEXT,
    next_retry_at   TIMESTAMP,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_notif_delivery_channel
        CHECK (channel IN ('INBOX','EMAIL','WEBHOOK')),
    CONSTRAINT chk_notif_delivery_status
        CHECK (status IN ('PENDING','SENT','FAILED','READ'))
);
CREATE INDEX idx_notif_delivery_user_unread ON notification_delivery(user_id, created_at DESC)
    WHERE channel = 'INBOX' AND status IN ('SENT', 'PENDING') AND read_at IS NULL;
CREATE INDEX idx_notif_delivery_pending     ON notification_delivery(status, next_retry_at)
    WHERE status IN ('PENDING','FAILED');
CREATE INDEX idx_notif_delivery_event       ON notification_delivery(event_id);

-- ---------- 5. NOTIFICATION SUBSCRIPTION ----------
CREATE TABLE notification_subscription (
    id            BIGSERIAL   PRIMARY KEY,
    user_id       BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type    VARCHAR(64) NOT NULL,                         -- '*' = all
    channel       VARCHAR(16) NOT NULL,                         -- INBOX, EMAIL
    enabled       BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMP   NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_subscription UNIQUE (user_id, event_type, channel),
    CONSTRAINT chk_sub_channel CHECK (channel IN ('INBOX','EMAIL'))
);
CREATE INDEX idx_subscription_lookup ON notification_subscription(event_type, channel, enabled);

-- ---------- 6. WEBHOOK ENDPOINT (system-level) ----------
CREATE TABLE webhook_endpoint (
    id              BIGSERIAL    PRIMARY KEY,
    name            VARCHAR(128) NOT NULL,
    url             VARCHAR(1024) NOT NULL,
    secret          VARCHAR(255),                                -- HMAC-SHA256 signature; encrypted in service layer
    event_types     TEXT         NOT NULL,                       -- comma-separated list, '*' = all
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by      BIGINT       REFERENCES users(id),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by      BIGINT       REFERENCES users(id),
    deleted_at      TIMESTAMP
);
CREATE INDEX idx_webhook_enabled ON webhook_endpoint(enabled) WHERE deleted_at IS NULL;

-- ---------- 7. NOTIFICATION TEMPLATE (optional override) ----------
-- Default templates inline trong code; bảng này cho phép admin override per-event-type
CREATE TABLE notification_template (
    id              BIGSERIAL    PRIMARY KEY,
    event_type      VARCHAR(64)  NOT NULL,
    channel         VARCHAR(16)  NOT NULL,                       -- INBOX, EMAIL
    locale          VARCHAR(8)   NOT NULL,                       -- 'vi' hoặc 'en'
    subject         VARCHAR(512),                                -- email subject hoặc inbox title
    body            TEXT         NOT NULL,                       -- Mustache template
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_template UNIQUE (event_type, channel, locale),
    CONSTRAINT chk_template_channel CHECK (channel IN ('INBOX','EMAIL')),
    CONSTRAINT chk_template_locale  CHECK (locale  IN ('vi','en'))
);

-- ---------- 8. NEW PERMISSIONS ----------
INSERT INTO permission (code, description) VALUES
    ('lifecycle.transition', 'Đổi trạng thái CI'),
    ('contract.read',        'Xem hợp đồng'),
    ('contract.write',       'Tạo/sửa hợp đồng'),
    ('contract.delete',      'Xóa hợp đồng'),
    ('notification.admin',   'Quản lý webhook + template thông báo');

-- Gán vào role
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'ADMIN' AND p.code IN
    ('lifecycle.transition','contract.read','contract.write','contract.delete','notification.admin');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'OWNER' AND p.code IN
    ('lifecycle.transition','contract.read','contract.write');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'VIEWER' AND p.code IN ('contract.read');

-- ---------- 9. SEED DEFAULT SUBSCRIPTIONS ----------
-- Tất cả user hiện có được subscribe INBOX cho mọi event (event_type='*')
INSERT INTO notification_subscription (user_id, event_type, channel, enabled)
SELECT id, '*', 'INBOX', TRUE FROM users WHERE deleted_at IS NULL
ON CONFLICT DO NOTHING;
