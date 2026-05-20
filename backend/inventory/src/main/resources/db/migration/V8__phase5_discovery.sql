-- =============================================================================
-- V8 — Phase 5: Auto-discovery (scaffold)
--
-- Pilot không nhúng SNMP4J / sshd-mina (deps nặng). Phase 5 chỉ scaffold:
--   - bảng credential / session / finding
--   - probe stub (FILE_IMPORT, MANUAL_BATCH) — operator paste findings
--   - reconciliation engine match findings với CI hiện có
--   - apply: tạo CI mới hoặc update CI hiện có
--
-- Phase 5.5 sẽ thêm probe SNMP/SSH thực sự (chỉ cần thay implementation).
-- =============================================================================

-- ---------- 1. DISCOVERY CREDENTIAL ----------
CREATE TABLE discovery_credential (
    id                BIGSERIAL    PRIMARY KEY,
    name              VARCHAR(128) NOT NULL,
    credential_type   VARCHAR(32)  NOT NULL,
    -- Encrypted via app layer; pilot dùng plaintext placeholder.
    encrypted_value   TEXT,
    username          VARCHAR(128),
    scope_cidr        VARCHAR(64),
    scope_tag         VARCHAR(128),
    enabled           BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by        BIGINT       REFERENCES users(id),
    updated_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by        BIGINT       REFERENCES users(id),
    deleted_at        TIMESTAMP,
    CONSTRAINT chk_cred_type CHECK (credential_type IN ('SSH_PASSWORD','SSH_KEY','WINRM','SNMP_V2','SNMP_V3'))
);
CREATE INDEX idx_cred_enabled ON discovery_credential(enabled) WHERE deleted_at IS NULL;

-- ---------- 2. DISCOVERY SESSION ----------
CREATE TABLE discovery_session (
    id                BIGSERIAL    PRIMARY KEY,
    name              VARCHAR(255) NOT NULL,
    probe_type        VARCHAR(32)  NOT NULL,
    -- vd 10.0.0.0/24 hoặc list hosts CSV
    target_scope      TEXT,
    credential_id     BIGINT       REFERENCES discovery_credential(id),
    status            VARCHAR(16)  NOT NULL DEFAULT 'PENDING',
    started_at        TIMESTAMP,
    completed_at      TIMESTAMP,
    summary           JSONB        NOT NULL DEFAULT '{}'::jsonb,
    error_message     TEXT,
    triggered_by      BIGINT       REFERENCES users(id),
    created_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_probe_type CHECK (probe_type IN ('SNMP_SCAN','SSH_PROBE','WINRM_PROBE','FILE_IMPORT','MANUAL_BATCH')),
    CONSTRAINT chk_session_status CHECK (status IN ('PENDING','RUNNING','COMPLETED','FAILED','CANCELLED'))
);
CREATE INDEX idx_session_status ON discovery_session(status, created_at DESC);
CREATE INDEX idx_session_probe  ON discovery_session(probe_type);

-- ---------- 3. DISCOVERY FINDING ----------
CREATE TABLE discovery_finding (
    id                BIGSERIAL    PRIMARY KEY,
    session_id        BIGINT       NOT NULL REFERENCES discovery_session(id) ON DELETE CASCADE,
    finding_type      VARCHAR(32)  NOT NULL,
    -- Identification fields
    hostname          VARCHAR(255),
    fqdn              VARCHAR(255),
    ip                VARCHAR(45),
    mac               VARCHAR(17),
    serial_number     VARCHAR(128),
    vendor            VARCHAR(128),
    model             VARCHAR(128),
    -- Full data
    fingerprint       JSONB        NOT NULL DEFAULT '{}'::jsonb,
    -- Reconciliation
    match_status      VARCHAR(32)  NOT NULL DEFAULT 'NEW',
    matched_ci_id     BIGINT       REFERENCES ci(id),
    match_reason      TEXT,
    -- Lifecycle
    applied           BOOLEAN      NOT NULL DEFAULT FALSE,
    applied_at        TIMESTAMP,
    applied_by        BIGINT       REFERENCES users(id),
    apply_action      VARCHAR(32),
    created_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_finding_type   CHECK (finding_type IN ('SERVER','NETWORK_DEVICE','STORAGE','OTHER')),
    CONSTRAINT chk_match_status   CHECK (match_status IN ('NEW','MATCHED','CONFLICTING','IGNORED')),
    CONSTRAINT chk_apply_action   CHECK (apply_action IS NULL OR apply_action IN ('CREATED','UPDATED','SKIPPED'))
);
CREATE INDEX idx_finding_session  ON discovery_finding(session_id, match_status);
CREATE INDEX idx_finding_match    ON discovery_finding(matched_ci_id) WHERE matched_ci_id IS NOT NULL;
CREATE INDEX idx_finding_hostname ON discovery_finding(LOWER(hostname));
CREATE INDEX idx_finding_serial   ON discovery_finding(serial_number);

-- ---------- 4. PERMISSIONS ----------
INSERT INTO permission (code, description) VALUES
    ('discovery.read',  'Xem session + finding'),
    ('discovery.write', 'Tạo session + trigger probe'),
    ('discovery.apply', 'Apply finding vào CMDB'),
    ('discovery.admin', 'Quản lý credential');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'ADMIN' AND p.code IN
    ('discovery.read','discovery.write','discovery.apply','discovery.admin');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'OWNER' AND p.code IN ('discovery.read');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'VIEWER' AND p.code IN ('discovery.read');

COMMENT ON TABLE discovery_credential IS 'Phase 5 — credential cho SNMP/SSH/WinRM probe';
COMMENT ON TABLE discovery_session    IS 'Phase 5 — 1 lần chạy probe (SNMP scan / SSH / file import)';
COMMENT ON TABLE discovery_finding    IS 'Phase 5 — kết quả từng host/device phát hiện được';
