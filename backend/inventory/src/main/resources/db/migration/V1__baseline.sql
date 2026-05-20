-- =========================================================================
-- V1: Baseline schema cho pilot
-- Bao gồm: extensions, lookup tables, users + RBAC, refresh_token,
--          ci base + ci_server/ci_database/ci_application,
--          relationship_type + ci_relationship, tag + ci_tag,
--          audit_log (partitioned), auth_audit_log, import_job
-- =========================================================================

-- ---------- 1. EXTENSIONS ----------
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gin;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- 2. LOOKUP TABLES ----------
CREATE TABLE resource_type (
    code              VARCHAR(32)  PRIMARY KEY,
    display_name_vi   VARCHAR(128) NOT NULL,
    display_name_en   VARCHAR(128) NOT NULL,
    icon              VARCHAR(64),
    sort_order        INT NOT NULL DEFAULT 0
);

INSERT INTO resource_type (code, display_name_vi, display_name_en, sort_order) VALUES
    ('SERVER',           'Máy chủ',           'Server',           1),
    ('DATABASE',         'Cơ sở dữ liệu',     'Database',         2),
    ('APPLICATION',      'Ứng dụng',          'Application',      3),
    ('NETWORK_DEVICE',   'Thiết bị mạng',     'Network Device',   4),
    ('STORAGE',          'Lưu trữ',           'Storage',          5),
    ('CLOUD_RESOURCE',   'Tài nguyên cloud',  'Cloud Resource',   6),
    ('SOFTWARE_LICENSE', 'License phần mềm',  'Software License', 7),
    ('SSL_CERTIFICATE',  'Chứng chỉ SSL',     'SSL Certificate',  8);

CREATE TABLE ci_status (
    code              VARCHAR(32) PRIMARY KEY,
    display_name_vi   VARCHAR(64) NOT NULL,
    display_name_en   VARCHAR(64) NOT NULL,
    sort_order        INT NOT NULL DEFAULT 0
);

INSERT INTO ci_status VALUES
    ('PLANNED',     'Đã lên kế hoạch', 'Planned',     1),
    ('PROCURED',    'Đã mua sắm',      'Procured',    2),
    ('IN_USE',      'Đang sử dụng',    'In Use',      3),
    ('MAINTENANCE', 'Bảo trì',         'Maintenance', 4),
    ('RETIRED',     'Ngừng sử dụng',   'Retired',     5),
    ('DISPOSED',    'Đã thanh lý',     'Disposed',    6);

CREATE TABLE environment (
    code              VARCHAR(32) PRIMARY KEY,
    display_name_vi   VARCHAR(64) NOT NULL,
    display_name_en   VARCHAR(64) NOT NULL
);

INSERT INTO environment VALUES
    ('PROD',    'Sản xuất',   'Production'),
    ('STAGING', 'Staging',    'Staging'),
    ('DEV',     'Phát triển', 'Development'),
    ('TEST',    'Kiểm thử',   'Test');

-- ---------- 3. USERS & RBAC ----------
CREATE TABLE users (
    id                    BIGSERIAL    PRIMARY KEY,
    username              VARCHAR(64)  NOT NULL UNIQUE,
    email                 VARCHAR(255) NOT NULL UNIQUE,
    full_name             VARCHAR(255),
    password_hash         VARCHAR(255) NOT NULL,
    password_changed_at   TIMESTAMP,   -- NULL = user must change password on next login
    mfa_secret_encrypted  VARCHAR(255),
    is_mfa_enabled        BOOLEAN      NOT NULL DEFAULT FALSE,
    status                VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE',
    failed_login_count    INT          NOT NULL DEFAULT 0,
    locked_until          TIMESTAMP,
    language_pref         VARCHAR(8)   NOT NULL DEFAULT 'vi',
    last_login_at         TIMESTAMP,
    created_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by            BIGINT       REFERENCES users(id),
    updated_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by            BIGINT       REFERENCES users(id),
    deleted_at            TIMESTAMP,
    version               BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT chk_users_status CHECK (status IN ('ACTIVE', 'LOCKED', 'DISABLED'))
);
CREATE INDEX idx_users_status ON users(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_email  ON users(email)  WHERE deleted_at IS NULL;

CREATE TABLE role (
    id           BIGSERIAL    PRIMARY KEY,
    code         VARCHAR(32)  NOT NULL UNIQUE,
    name_vi      VARCHAR(128) NOT NULL,
    name_en      VARCHAR(128) NOT NULL,
    description  TEXT,
    is_system    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP    NOT NULL DEFAULT NOW()
);

INSERT INTO role (code, name_vi, name_en, is_system, description) VALUES
    ('ADMIN',  'Quản trị viên', 'Administrator', TRUE, 'Toàn quyền hệ thống'),
    ('VIEWER', 'Người xem',     'Viewer',        TRUE, 'Chỉ đọc'),
    ('OWNER',  'Chủ sở hữu',    'Owner',         TRUE, 'Quản lý CI mình sở hữu');

CREATE TABLE permission (
    id           BIGSERIAL   PRIMARY KEY,
    code         VARCHAR(64) NOT NULL UNIQUE,
    description  TEXT
);

INSERT INTO permission (code, description) VALUES
    ('ci.read',         'Xem CI'),
    ('ci.write',        'Tạo/sửa CI'),
    ('ci.delete',       'Xóa CI'),
    ('ci.import',       'Import CI từ Excel'),
    ('ci.export',       'Export CI ra Excel'),
    ('relationship.write', 'Tạo/sửa quan hệ CI'),
    ('tag.manage',      'Quản lý tag'),
    ('user.read',       'Xem user'),
    ('user.manage',     'Tạo/sửa/xóa user'),
    ('role.manage',     'Gán role cho user'),
    ('audit.read',      'Xem audit log');

CREATE TABLE role_permission (
    role_id        BIGINT NOT NULL REFERENCES role(id) ON DELETE CASCADE,
    permission_id  BIGINT NOT NULL REFERENCES permission(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- Seed: ADMIN có tất cả; VIEWER có read; OWNER có read + write CI của mình (check ở service layer)
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r CROSS JOIN permission p WHERE r.code = 'ADMIN';

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'VIEWER' AND p.code IN ('ci.read', 'ci.export', 'user.read');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'OWNER' AND p.code IN ('ci.read', 'ci.write', 'ci.import', 'ci.export', 'relationship.write');

CREATE TABLE user_role (
    user_id     BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id     BIGINT    NOT NULL REFERENCES role(id) ON DELETE CASCADE,
    granted_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    granted_by  BIGINT    REFERENCES users(id),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE refresh_token (
    id          BIGSERIAL    PRIMARY KEY,
    user_id     BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(255) NOT NULL UNIQUE,
    expires_at  TIMESTAMP    NOT NULL,
    revoked_at  TIMESTAMP,
    user_agent  VARCHAR(512),
    ip_address  VARCHAR(45),
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_refresh_token_user    ON refresh_token(user_id)    WHERE revoked_at IS NULL;
CREATE INDEX idx_refresh_token_expires ON refresh_token(expires_at);

CREATE TABLE password_history (
    id             BIGSERIAL    PRIMARY KEY,
    user_id        BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    password_hash  VARCHAR(255) NOT NULL,
    created_at     TIMESTAMP    NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_password_history_user ON password_history(user_id, created_at DESC);

-- ---------- 4. CI BASE TABLE ----------
CREATE TABLE ci (
    id                     BIGSERIAL    PRIMARY KEY,
    code                   VARCHAR(64)  NOT NULL UNIQUE,
    name                   VARCHAR(255) NOT NULL,
    resource_type          VARCHAR(32)  NOT NULL REFERENCES resource_type(code),
    description            TEXT,
    status                 VARCHAR(32)  NOT NULL DEFAULT 'PLANNED' REFERENCES ci_status(code),
    environment            VARCHAR(32)  REFERENCES environment(code),
    business_criticality   VARCHAR(16),
    technical_owner_id     BIGINT       REFERENCES users(id),
    business_owner_id      BIGINT       REFERENCES users(id),
    vendor                 VARCHAR(128),
    vendor_contact         VARCHAR(255),
    go_live_date           DATE,
    warranty_expiry_date   DATE,
    cost_monthly           NUMERIC(15, 2),
    extra_attributes       JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at             TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by             BIGINT       REFERENCES users(id),
    updated_at             TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by             BIGINT       REFERENCES users(id),
    deleted_at             TIMESTAMP,
    version                BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT chk_ci_criticality
        CHECK (business_criticality IS NULL OR business_criticality IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW'))
);
CREATE INDEX idx_ci_resource_type    ON ci(resource_type)      WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_status           ON ci(status)             WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_environment      ON ci(environment)        WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_tech_owner       ON ci(technical_owner_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_biz_owner        ON ci(business_owner_id)  WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_warranty_expiry  ON ci(warranty_expiry_date) WHERE warranty_expiry_date IS NOT NULL;
CREATE INDEX idx_ci_name_trgm        ON ci USING gin (name gin_trgm_ops);
CREATE INDEX idx_ci_extra_attributes ON ci USING gin (extra_attributes);

-- ---------- 5. CI SERVER ----------
CREATE TABLE ci_server (
    ci_id           BIGINT       PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
    hostname        VARCHAR(255) NOT NULL,
    fqdn            VARCHAR(255),
    ip_private      VARCHAR(45),
    ip_public       VARCHAR(45),
    mac_address     VARCHAR(17),
    server_type     VARCHAR(32),
    manufacturer    VARCHAR(128),
    model           VARCHAR(128),
    serial_number   VARCHAR(128),
    cpu_cores       INT,
    cpu_model       VARCHAR(128),
    ram_gb          INT,
    disk_total_gb   INT,
    disk_type       VARCHAR(16),
    os_name         VARCHAR(128),
    os_version      VARCHAR(64),
    kernel_version  VARCHAR(64),
    architecture    VARCHAR(16),
    hypervisor      VARCHAR(32),
    cluster_name    VARCHAR(128),
    datacenter      VARCHAR(128),
    rack            VARCHAR(64),
    rack_unit       INT,
    patch_level     VARCHAR(64),
    install_date    DATE,
    CONSTRAINT chk_server_type
        CHECK (server_type IS NULL OR server_type IN ('PHYSICAL', 'VM', 'CONTAINER_HOST'))
);
CREATE INDEX idx_ci_server_hostname   ON ci_server(hostname);
CREATE INDEX idx_ci_server_ip_private ON ci_server(ip_private);
CREATE INDEX idx_ci_server_serial     ON ci_server(serial_number);

-- ---------- 6. CI DATABASE ----------
CREATE TABLE ci_database (
    ci_id                       BIGINT         PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
    db_name                     VARCHAR(255)   NOT NULL,
    instance_name               VARCHAR(128),
    engine                      VARCHAR(32)    NOT NULL,
    engine_version              VARCHAR(64),
    edition                     VARCHAR(32),
    host                        VARCHAR(255),
    port                        INT,
    deployment_model            VARCHAR(32),
    storage_engine              VARCHAR(64),
    current_size_gb             NUMERIC(15, 2),
    max_size_gb                 NUMERIC(15, 2),
    auth_method                 VARCHAR(32),
    connection_string_template  TEXT,
    is_encryption_at_rest       BOOLEAN        NOT NULL DEFAULT FALSE,
    is_encryption_in_transit    BOOLEAN        NOT NULL DEFAULT FALSE,
    backup_schedule             VARCHAR(128),
    retention_days              INT,
    rpo_minutes                 INT,
    rto_minutes                 INT,
    vault_secret_path           VARCHAR(255),
    CONSTRAINT chk_db_engine
        CHECK (engine IN ('ORACLE', 'MYSQL', 'MARIADB', 'POSTGRESQL', 'SQLITE', 'SQL_SERVER', 'MONGODB', 'REDIS')),
    CONSTRAINT chk_db_port CHECK (port IS NULL OR (port > 0 AND port <= 65535))
);
CREATE INDEX idx_ci_database_engine ON ci_database(engine);
CREATE INDEX idx_ci_database_host   ON ci_database(host);

-- ---------- 7. CI APPLICATION ----------
CREATE TABLE ci_application (
    ci_id                BIGINT         PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
    app_name             VARCHAR(255)   NOT NULL,
    version              VARCHAR(64),
    app_type             VARCHAR(32),
    url                  VARCHAR(512),
    tech_stack           VARCHAR(255),
    framework            VARCHAR(128),
    repository_url       VARCHAR(512),
    cicd_pipeline_url    VARCHAR(512),
    user_count           INT,
    sla_uptime_percent   NUMERIC(5, 2),
    license_type         VARCHAR(32),
    license_count        INT,
    license_expiry_date  DATE,
    license_cost         NUMERIC(15, 2),
    department           VARCHAR(128),
    CONSTRAINT chk_app_type
        CHECK (app_type IS NULL OR app_type IN ('WEB', 'MOBILE', 'DESKTOP', 'MICROSERVICE', 'BATCH_JOB'))
);
CREATE INDEX idx_ci_app_type           ON ci_application(app_type);
CREATE INDEX idx_ci_app_license_expiry ON ci_application(license_expiry_date)
    WHERE license_expiry_date IS NOT NULL;

-- ---------- 8. RELATIONSHIPS ----------
CREATE TABLE relationship_type (
    code         VARCHAR(32) PRIMARY KEY,
    name_vi      VARCHAR(64) NOT NULL,
    name_en      VARCHAR(64) NOT NULL,
    description  TEXT
);

INSERT INTO relationship_type VALUES
    ('RUNS_ON',     'Chạy trên',     'Runs on',     'Ứng dụng chạy trên server, VM trên host'),
    ('CONNECTS_TO', 'Kết nối tới',   'Connects to', 'Kết nối mạng giữa hai CI'),
    ('DEPENDS_ON',  'Phụ thuộc vào', 'Depends on',  'Phụ thuộc nghiệp vụ'),
    ('HOSTS',       'Đang host',     'Hosts',       'Ngược của RUNS_ON'),
    ('USES',        'Sử dụng',       'Uses',        'Sử dụng service/license/storage');

CREATE TABLE ci_relationship (
    id                 BIGSERIAL   PRIMARY KEY,
    source_ci_id       BIGINT      NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
    target_ci_id       BIGINT      NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
    relationship_type  VARCHAR(32) NOT NULL REFERENCES relationship_type(code),
    description        TEXT,
    created_at         TIMESTAMP   NOT NULL DEFAULT NOW(),
    created_by         BIGINT      REFERENCES users(id),
    UNIQUE (source_ci_id, target_ci_id, relationship_type),
    CONSTRAINT chk_rel_no_self_loop CHECK (source_ci_id != target_ci_id)
);
CREATE INDEX idx_rel_source ON ci_relationship(source_ci_id);
CREATE INDEX idx_rel_target ON ci_relationship(target_ci_id);
CREATE INDEX idx_rel_type   ON ci_relationship(relationship_type);

-- ---------- 9. TAGS ----------
CREATE TABLE tag (
    id          BIGSERIAL   PRIMARY KEY,
    name        VARCHAR(64) NOT NULL UNIQUE,
    color       VARCHAR(7),
    created_at  TIMESTAMP   NOT NULL DEFAULT NOW()
);

CREATE TABLE ci_tag (
    ci_id   BIGINT NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
    tag_id  BIGINT NOT NULL REFERENCES tag(id) ON DELETE CASCADE,
    PRIMARY KEY (ci_id, tag_id)
);
CREATE INDEX idx_ci_tag_tag ON ci_tag(tag_id);

-- ---------- 10. AUDIT LOG (partitioned by month) ----------
CREATE TABLE audit_log (
    id            BIGSERIAL,
    occurred_at   TIMESTAMP   NOT NULL DEFAULT NOW(),
    user_id       BIGINT,
    username      VARCHAR(64),
    action        VARCHAR(64) NOT NULL,
    entity_type   VARCHAR(64),
    entity_id     VARCHAR(64),
    before_value  JSONB,
    after_value   JSONB,
    ip_address    VARCHAR(45),
    user_agent    VARCHAR(512),
    request_id    VARCHAR(64),
    PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);

-- Tạo 12 tháng partition đầu (job hàng tháng sẽ tạo tiếp)
CREATE TABLE audit_log_2026_01 PARTITION OF audit_log FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE audit_log_2026_02 PARTITION OF audit_log FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE audit_log_2026_03 PARTITION OF audit_log FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE audit_log_2026_04 PARTITION OF audit_log FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE audit_log_2026_05 PARTITION OF audit_log FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE TABLE audit_log_2026_06 PARTITION OF audit_log FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
CREATE TABLE audit_log_2026_07 PARTITION OF audit_log FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
CREATE TABLE audit_log_2026_08 PARTITION OF audit_log FOR VALUES FROM ('2026-08-01') TO ('2026-09-01');
CREATE TABLE audit_log_2026_09 PARTITION OF audit_log FOR VALUES FROM ('2026-09-01') TO ('2026-10-01');
CREATE TABLE audit_log_2026_10 PARTITION OF audit_log FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');
CREATE TABLE audit_log_2026_11 PARTITION OF audit_log FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE audit_log_2026_12 PARTITION OF audit_log FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
CREATE TABLE audit_log_2027_01 PARTITION OF audit_log FOR VALUES FROM ('2027-01-01') TO ('2027-02-01');

CREATE INDEX idx_audit_user     ON audit_log(user_id);
CREATE INDEX idx_audit_entity   ON audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_occurred ON audit_log(occurred_at);

-- ---------- 11. AUTH AUDIT LOG ----------
CREATE TABLE auth_audit_log (
    id                  BIGSERIAL    PRIMARY KEY,
    occurred_at         TIMESTAMP    NOT NULL DEFAULT NOW(),
    user_id             BIGINT       REFERENCES users(id),
    username_attempted  VARCHAR(64),
    event_type          VARCHAR(32)  NOT NULL,
    ip_address          VARCHAR(45),
    user_agent          VARCHAR(512),
    failure_reason      VARCHAR(255),
    CONSTRAINT chk_auth_event
        CHECK (event_type IN ('LOGIN_SUCCESS', 'LOGIN_FAIL', 'MFA_SUCCESS', 'MFA_FAIL',
                              'LOGOUT', 'TOKEN_REFRESH', 'PASSWORD_CHANGE', 'ACCOUNT_LOCKED', 'ACCOUNT_UNLOCKED'))
);
CREATE INDEX idx_auth_audit_user     ON auth_audit_log(user_id);
CREATE INDEX idx_auth_audit_occurred ON auth_audit_log(occurred_at);
CREATE INDEX idx_auth_audit_event    ON auth_audit_log(event_type);

-- ---------- 12. IMPORT JOB TRACKING ----------
CREATE TABLE import_job (
    id               BIGSERIAL    PRIMARY KEY,
    resource_type    VARCHAR(32)  NOT NULL,
    file_name        VARCHAR(255),
    file_size_bytes  BIGINT,
    total_rows       INT,
    status           VARCHAR(16)  NOT NULL DEFAULT 'PENDING',
    error_count      INT          NOT NULL DEFAULT 0,
    error_report     JSONB,
    started_at       TIMESTAMP    NOT NULL DEFAULT NOW(),
    finished_at      TIMESTAMP,
    user_id          BIGINT       REFERENCES users(id),
    CONSTRAINT chk_import_status
        CHECK (status IN ('PENDING', 'VALIDATING', 'IMPORTING', 'SUCCESS', 'FAILED'))
);
CREATE INDEX idx_import_job_user   ON import_job(user_id);
CREATE INDEX idx_import_job_status ON import_job(status);

-- =========================================================================
-- TODO sau migration:
-- 1. Tạo initial admin user thông qua CommandLineRunner (Java),
--    đọc password từ env ADMIN_BOOTSTRAP_PASSWORD; chỉ chạy khi users empty.
-- 2. Job hàng tháng tạo partition audit_log_<yyyy_mm> tiếp theo.
-- 3. Job hàng đêm xóa refresh_token expires_at < NOW() - 30 days.
-- =========================================================================
