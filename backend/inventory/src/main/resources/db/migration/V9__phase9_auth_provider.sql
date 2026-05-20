-- =============================================================================
-- V9 — Phase 9: Enterprise auth scaffold (SAML/LDAP/SSO) + hardening artifacts
--
-- Pilot không nhúng spring-security-saml2 / ldaptive (deps nặng + cần IdP thật).
-- V9 chỉ scaffold bảng cấu hình; phase 9.5 sẽ thêm bean implementation.
-- =============================================================================

-- ---------- 1. AUTH PROVIDER CONFIG ----------
-- 1 row per provider (Azure AD, Okta, LDAP server, etc.)
CREATE TABLE auth_provider (
    id                   BIGSERIAL    PRIMARY KEY,
    code                 VARCHAR(64)  NOT NULL UNIQUE,
    display_name         VARCHAR(255) NOT NULL,
    provider_type        VARCHAR(32)  NOT NULL,
    enabled              BOOLEAN      NOT NULL DEFAULT FALSE,
    -- SAML fields (NULL nếu LDAP/local)
    saml_entity_id       VARCHAR(512),
    saml_sso_url         VARCHAR(512),
    saml_slo_url         VARCHAR(512),
    saml_signing_cert    TEXT,
    -- LDAP fields (NULL nếu SAML)
    ldap_url             VARCHAR(512),
    ldap_base_dn         VARCHAR(512),
    ldap_user_dn_pattern VARCHAR(512),
    ldap_bind_dn         VARCHAR(512),
    ldap_bind_password   VARCHAR(512),                  -- encrypted ở app layer
    ldap_group_search_base VARCHAR(512),
    ldap_sync_cron       VARCHAR(64)  DEFAULT '0 0 3 * * *',
    -- Common
    attribute_mapping    JSONB        NOT NULL DEFAULT '{}'::jsonb,
    group_role_mapping   JSONB        NOT NULL DEFAULT '{}'::jsonb,
    auto_provision       BOOLEAN      NOT NULL DEFAULT TRUE,
    default_roles        TEXT,                          -- comma-separated role codes
    created_at           TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by           BIGINT       REFERENCES users(id),
    updated_at           TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by           BIGINT       REFERENCES users(id),
    deleted_at           TIMESTAMP,
    CONSTRAINT chk_provider_type CHECK (provider_type IN ('SAML','LDAP','OIDC','LOCAL'))
);
CREATE INDEX idx_auth_provider_enabled ON auth_provider(enabled) WHERE deleted_at IS NULL;
CREATE INDEX idx_auth_provider_type    ON auth_provider(provider_type) WHERE deleted_at IS NULL;

-- ---------- 2. EXTEND users: tracking federated identity ----------
ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_id BIGINT REFERENCES auth_provider(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS external_subject VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_users_external_subject ON users(provider_id, external_subject) WHERE provider_id IS NOT NULL;

-- ---------- 3. SECURITY EVENT (extended audit for Phase 9 hardening) ----------
-- Pilot dùng auth_audit_log; Phase 9 thêm bảng riêng cho events không phải auth
-- (vd: failed integrity check, config change, sensitive data access).
CREATE TABLE security_event (
    id              BIGSERIAL    PRIMARY KEY,
    event_type      VARCHAR(64)  NOT NULL,
    severity        VARCHAR(16)  NOT NULL DEFAULT 'INFO',
    user_id         BIGINT       REFERENCES users(id),
    username        VARCHAR(64),
    client_ip       VARCHAR(45),
    user_agent      VARCHAR(512),
    target_entity   VARCHAR(128),
    target_id       VARCHAR(64),
    details         JSONB        NOT NULL DEFAULT '{}'::jsonb,
    occurred_at     TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_sec_event_severity CHECK (severity IN ('INFO','WARNING','ERROR','CRITICAL'))
);
CREATE INDEX idx_sec_event_type     ON security_event(event_type, occurred_at DESC);
CREATE INDEX idx_sec_event_user     ON security_event(user_id, occurred_at DESC);
CREATE INDEX idx_sec_event_severity ON security_event(severity, occurred_at DESC);

-- ---------- 4. PERMISSIONS ----------
INSERT INTO permission (code, description) VALUES
    ('auth_provider.admin', 'Quản lý SSO/LDAP provider'),
    ('security_event.read', 'Xem security event log');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'ADMIN' AND p.code IN ('auth_provider.admin','security_event.read');

-- ---------- 5. SEED LOCAL PROVIDER ----------
INSERT INTO auth_provider (code, display_name, provider_type, enabled, auto_provision, default_roles)
VALUES ('LOCAL', 'Local accounts', 'LOCAL', TRUE, FALSE, 'VIEWER')
ON CONFLICT (code) DO NOTHING;

COMMENT ON TABLE auth_provider  IS 'Phase 9 — config SSO SAML / LDAP / OIDC providers';
COMMENT ON TABLE security_event IS 'Phase 9 — security event log riêng cho hardening';
