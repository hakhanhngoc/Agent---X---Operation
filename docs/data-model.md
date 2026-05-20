# Data Model — PostgreSQL Schema

Tài liệu mô tả schema database cho **pilot scope**. Các bảng cho phase sau (Network Device, Storage, Cloud, License, SSL, monitoring metric cache, RCA rule, notification, ITSM mapping) sẽ thêm dần theo Flyway migration mới.

## Naming convention

- Bảng: `snake_case`, danh từ số ít (`ci`, `users`, không phải `cis`, `user`). Riêng `users` để tránh keyword PostgreSQL.
- Cột: `snake_case`. Boolean luôn bắt đầu bằng `is_` hoặc `has_` (`is_system`, `has_mfa`).
- Khóa chính: `id BIGSERIAL`. Khóa ngoại: `<entity>_id`.
- Timestamp: `created_at`, `updated_at` (UTC, no timezone — chuẩn hóa server side về UTC).
- Soft delete: `deleted_at` nullable. Active record = `deleted_at IS NULL`.
- Optimistic locking: cột `version BIGINT` cho mọi entity mutate.
- Index naming: `idx_<table>_<columns>`.

## Migration strategy (Flyway)

- Versioned migrations: `V<num>__<description>.sql` trong `backend/inventory/src/main/resources/db/migration/`.
- Không sửa migration đã chạy production. Sai → tạo migration mới.
- Migration phải **idempotent** ở mức có thể (`CREATE TABLE IF NOT EXISTS` cho lookup; constraint thì không).
- Repeatable migration `R__<name>.sql` cho view, function, seed lookup data.

## 1. Extensions

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;          -- fuzzy search
CREATE EXTENSION IF NOT EXISTS btree_gin;        -- GIN index trên cột thường
CREATE EXTENSION IF NOT EXISTS pgcrypto;         -- mã hóa cột nhạy cảm trước khi có Vault
```

## 2. Lookup tables (seed via Flyway R__ migration)

```sql
CREATE TABLE resource_type (
  code               VARCHAR(32) PRIMARY KEY,
  display_name_vi    VARCHAR(128) NOT NULL,
  display_name_en    VARCHAR(128) NOT NULL,
  icon               VARCHAR(64),
  sort_order         INT DEFAULT 0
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
  code VARCHAR(32) PRIMARY KEY,
  display_name_vi VARCHAR(64),
  display_name_en VARCHAR(64),
  sort_order INT DEFAULT 0
);
INSERT INTO ci_status VALUES
  ('PLANNED',     'Đã lên kế hoạch', 'Planned',     1),
  ('PROCURED',    'Đã mua sắm',      'Procured',    2),
  ('IN_USE',      'Đang sử dụng',    'In Use',      3),
  ('MAINTENANCE', 'Bảo trì',         'Maintenance', 4),
  ('RETIRED',     'Ngừng sử dụng',   'Retired',     5),
  ('DISPOSED',    'Đã thanh lý',     'Disposed',    6);

CREATE TABLE environment (
  code VARCHAR(32) PRIMARY KEY,
  display_name_vi VARCHAR(64),
  display_name_en VARCHAR(64)
);
INSERT INTO environment VALUES
  ('PROD',    'Sản xuất',  'Production'),
  ('STAGING', 'Staging',   'Staging'),
  ('DEV',     'Phát triển','Development'),
  ('TEST',    'Kiểm thử',  'Test');
```

## 3. User Management & RBAC

```sql
CREATE TABLE users (
  id                    BIGSERIAL PRIMARY KEY,
  username              VARCHAR(64) NOT NULL UNIQUE,
  email                 VARCHAR(255) NOT NULL UNIQUE,
  full_name             VARCHAR(255),
  password_hash         VARCHAR(255) NOT NULL,         -- BCrypt cost ≥ 12
  password_changed_at   TIMESTAMP NOT NULL DEFAULT NOW(),
  mfa_secret_encrypted  VARCHAR(255),                   -- pgcrypto encrypted
  is_mfa_enabled        BOOLEAN NOT NULL DEFAULT FALSE,
  status                VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',  -- ACTIVE, LOCKED, DISABLED
  failed_login_count    INT NOT NULL DEFAULT 0,
  locked_until          TIMESTAMP,
  language_pref         VARCHAR(8) NOT NULL DEFAULT 'vi',
  last_login_at         TIMESTAMP,
  created_at            TIMESTAMP NOT NULL DEFAULT NOW(),
  created_by            BIGINT REFERENCES users(id),
  updated_at            TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_by            BIGINT REFERENCES users(id),
  deleted_at            TIMESTAMP,
  version               BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_users_status ON users(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_email ON users(email) WHERE deleted_at IS NULL;

CREATE TABLE role (
  id             BIGSERIAL PRIMARY KEY,
  code           VARCHAR(32) NOT NULL UNIQUE,
  name_vi        VARCHAR(128) NOT NULL,
  name_en        VARCHAR(128) NOT NULL,
  description    TEXT,
  is_system      BOOLEAN NOT NULL DEFAULT FALSE,        -- system role không cho xóa
  created_at     TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMP NOT NULL DEFAULT NOW()
);
INSERT INTO role (code, name_vi, name_en, is_system) VALUES
  ('ADMIN',  'Quản trị viên', 'Administrator', TRUE),
  ('VIEWER', 'Người xem',     'Viewer',        TRUE),
  ('OWNER',  'Chủ sở hữu',    'Owner',         TRUE);

CREATE TABLE permission (
  id           BIGSERIAL PRIMARY KEY,
  code         VARCHAR(64) NOT NULL UNIQUE,            -- vd: ci.read, ci.write, audit.read
  description  TEXT
);
-- Seed permission qua R__seed_permissions.sql

CREATE TABLE role_permission (
  role_id        BIGINT NOT NULL REFERENCES role(id) ON DELETE CASCADE,
  permission_id  BIGINT NOT NULL REFERENCES permission(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_role (
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id      BIGINT NOT NULL REFERENCES role(id) ON DELETE CASCADE,
  granted_at   TIMESTAMP NOT NULL DEFAULT NOW(),
  granted_by   BIGINT REFERENCES users(id),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE refresh_token (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   VARCHAR(255) NOT NULL UNIQUE,            -- SHA-256 của raw token
  expires_at   TIMESTAMP NOT NULL,
  revoked_at   TIMESTAMP,
  user_agent   VARCHAR(512),
  ip_address   INET,
  created_at   TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_refresh_token_user ON refresh_token(user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_refresh_token_expires ON refresh_token(expires_at);
```

## 4. CI Base + Type-specific tables

### 4.1. Base table `ci`

```sql
CREATE TABLE ci (
  id                     BIGSERIAL PRIMARY KEY,
  code                   VARCHAR(64) NOT NULL UNIQUE,   -- business code, dùng cho import/export
  name                   VARCHAR(255) NOT NULL,
  resource_type          VARCHAR(32) NOT NULL REFERENCES resource_type(code),
  description            TEXT,
  status                 VARCHAR(32) NOT NULL DEFAULT 'PLANNED' REFERENCES ci_status(code),
  environment            VARCHAR(32) REFERENCES environment(code),
  business_criticality   VARCHAR(16),                    -- CRITICAL, HIGH, MEDIUM, LOW
  technical_owner_id     BIGINT REFERENCES users(id),
  business_owner_id      BIGINT REFERENCES users(id),
  vendor                 VARCHAR(128),
  vendor_contact         VARCHAR(255),
  go_live_date           DATE,
  warranty_expiry_date   DATE,
  cost_monthly           NUMERIC(15, 2),
  extra_attributes       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at             TIMESTAMP NOT NULL DEFAULT NOW(),
  created_by             BIGINT REFERENCES users(id),
  updated_at             TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_by             BIGINT REFERENCES users(id),
  deleted_at             TIMESTAMP,
  version                BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_ci_resource_type     ON ci(resource_type)      WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_status            ON ci(status)             WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_environment       ON ci(environment)        WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_tech_owner        ON ci(technical_owner_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_biz_owner         ON ci(business_owner_id)  WHERE deleted_at IS NULL;
CREATE INDEX idx_ci_warranty_expiry   ON ci(warranty_expiry_date) WHERE warranty_expiry_date IS NOT NULL;
CREATE INDEX idx_ci_name_trgm         ON ci USING gin (name gin_trgm_ops);
CREATE INDEX idx_ci_extra_attributes  ON ci USING gin (extra_attributes);
```

### 4.2. `ci_server`

```sql
CREATE TABLE ci_server (
  ci_id              BIGINT PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
  hostname           VARCHAR(255) NOT NULL,
  fqdn               VARCHAR(255),
  ip_private         INET,
  ip_public          INET,
  mac_address        VARCHAR(17),
  server_type        VARCHAR(32),                 -- PHYSICAL, VM, CONTAINER_HOST
  manufacturer       VARCHAR(128),
  model              VARCHAR(128),
  serial_number      VARCHAR(128),
  cpu_cores          INT,
  cpu_model          VARCHAR(128),
  ram_gb             INT,
  disk_total_gb      INT,
  disk_type          VARCHAR(16),                 -- SSD, HDD, NVMe, MIXED
  os_name            VARCHAR(128),
  os_version         VARCHAR(64),
  kernel_version     VARCHAR(64),
  architecture       VARCHAR(16),                 -- x86_64, arm64
  hypervisor         VARCHAR(32),                 -- VMWARE, HYPER_V, KVM, PROXMOX
  cluster_name       VARCHAR(128),
  datacenter         VARCHAR(128),
  rack               VARCHAR(64),
  rack_unit          INT,
  patch_level        VARCHAR(64),
  install_date       DATE
);
CREATE INDEX idx_ci_server_hostname    ON ci_server(hostname);
CREATE INDEX idx_ci_server_ip_private  ON ci_server(ip_private);
CREATE INDEX idx_ci_server_serial      ON ci_server(serial_number);
```

### 4.3. `ci_database`

```sql
CREATE TABLE ci_database (
  ci_id                       BIGINT PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
  db_name                     VARCHAR(255) NOT NULL,
  instance_name               VARCHAR(128),
  engine                      VARCHAR(32) NOT NULL,    -- ORACLE, MYSQL, MARIADB, POSTGRESQL, SQLITE, SQL_SERVER
  engine_version              VARCHAR(64),
  edition                     VARCHAR(32),             -- STANDARD, ENTERPRISE, COMMUNITY
  host                        VARCHAR(255),
  port                        INT,
  deployment_model            VARCHAR(32),             -- STANDALONE, REPLICATION, CLUSTER, HA
  storage_engine              VARCHAR(64),
  current_size_gb             NUMERIC(15, 2),
  max_size_gb                 NUMERIC(15, 2),
  auth_method                 VARCHAR(32),
  connection_string_template  TEXT,                    -- KHÔNG kèm password
  is_encryption_at_rest       BOOLEAN DEFAULT FALSE,
  is_encryption_in_transit    BOOLEAN DEFAULT FALSE,
  backup_schedule             VARCHAR(128),
  retention_days              INT,
  rpo_minutes                 INT,
  rto_minutes                 INT,
  vault_secret_path           VARCHAR(255)             -- phase 2 mới dùng
);
CREATE INDEX idx_ci_database_engine ON ci_database(engine);
CREATE INDEX idx_ci_database_host   ON ci_database(host);
```

### 4.4. `ci_application`

```sql
CREATE TABLE ci_application (
  ci_id                  BIGINT PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
  app_name               VARCHAR(255) NOT NULL,
  version                VARCHAR(64),
  app_type               VARCHAR(32),             -- WEB, MOBILE, DESKTOP, MICROSERVICE, BATCH_JOB
  url                    VARCHAR(512),
  tech_stack             VARCHAR(255),
  framework              VARCHAR(128),
  repository_url         VARCHAR(512),
  cicd_pipeline_url      VARCHAR(512),
  user_count             INT,
  sla_uptime_percent     NUMERIC(5, 2),
  license_type           VARCHAR(32),             -- PER_USER, PER_CORE, SUBSCRIPTION, PERPETUAL
  license_count          INT,
  license_expiry_date    DATE,
  license_cost           NUMERIC(15, 2),
  department             VARCHAR(128)
);
CREATE INDEX idx_ci_app_type   ON ci_application(app_type);
CREATE INDEX idx_ci_app_license_expiry ON ci_application(license_expiry_date)
  WHERE license_expiry_date IS NOT NULL;
```

### 4.5. Bảng cho 5 nhóm tài nguyên còn lại (post-pilot)

`ci_network_device`, `ci_storage`, `ci_cloud_resource`, `ci_software_license`, `ci_ssl_certificate` — schema sẽ định nghĩa khi vào phase 2. Cấu trúc tương tự: PK = `ci_id` FK đến `ci(id)`.

## 5. CI Relationships

```sql
CREATE TABLE relationship_type (
  code            VARCHAR(32) PRIMARY KEY,
  name_vi         VARCHAR(64),
  name_en         VARCHAR(64),
  description     TEXT
);
INSERT INTO relationship_type VALUES
  ('RUNS_ON',      'Chạy trên',       'Runs on',
   'Ứng dụng chạy trên server, VM trên hypervisor host'),
  ('CONNECTS_TO',  'Kết nối tới',     'Connects to',
   'Kết nối mạng giữa hai CI'),
  ('DEPENDS_ON',   'Phụ thuộc vào',   'Depends on',
   'Phụ thuộc nghiệp vụ (app A cần DB B)'),
  ('HOSTS',        'Đang host',       'Hosts',
   'Ngược của RUNS_ON, cho query thuận chiều'),
  ('USES',         'Sử dụng',         'Uses',
   'Sử dụng service/license/storage');

CREATE TABLE ci_relationship (
  id                  BIGSERIAL PRIMARY KEY,
  source_ci_id        BIGINT NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
  target_ci_id        BIGINT NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
  relationship_type   VARCHAR(32) NOT NULL REFERENCES relationship_type(code),
  description         TEXT,
  created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
  created_by          BIGINT REFERENCES users(id),
  UNIQUE (source_ci_id, target_ci_id, relationship_type),
  CHECK (source_ci_id != target_ci_id)
);
CREATE INDEX idx_rel_source ON ci_relationship(source_ci_id);
CREATE INDEX idx_rel_target ON ci_relationship(target_ci_id);
CREATE INDEX idx_rel_type   ON ci_relationship(relationship_type);
```

### Impact analysis query (recursive CTE)

```sql
-- Downstream: tất cả CI bị ảnh hưởng nếu CI input fail
WITH RECURSIVE downstream AS (
  SELECT target_ci_id AS ci_id, 1 AS depth, ARRAY[source_ci_id, target_ci_id] AS path
  FROM ci_relationship WHERE source_ci_id = :rootId
  UNION ALL
  SELECT r.target_ci_id, d.depth + 1, d.path || r.target_ci_id
  FROM ci_relationship r
  JOIN downstream d ON r.source_ci_id = d.ci_id
  WHERE d.depth < 10 AND NOT (r.target_ci_id = ANY(d.path))  -- chống loop
)
SELECT DISTINCT ci_id, MIN(depth) AS min_depth
FROM downstream GROUP BY ci_id ORDER BY min_depth;
```

## 6. Tags

```sql
CREATE TABLE tag (
  id        BIGSERIAL PRIMARY KEY,
  name      VARCHAR(64) NOT NULL UNIQUE,
  color     VARCHAR(7),                              -- hex #RRGGBB
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE ci_tag (
  ci_id   BIGINT NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
  tag_id  BIGINT NOT NULL REFERENCES tag(id) ON DELETE CASCADE,
  PRIMARY KEY (ci_id, tag_id)
);
CREATE INDEX idx_ci_tag_tag ON ci_tag(tag_id);
```

## 7. Audit Log

```sql
-- Business audit, partitioned theo tháng để retention dễ
CREATE TABLE audit_log (
  id            BIGSERIAL,
  occurred_at   TIMESTAMP NOT NULL DEFAULT NOW(),
  user_id       BIGINT,
  username      VARCHAR(64),                          -- denormalized
  action        VARCHAR(64) NOT NULL,                 -- CREATE, UPDATE, DELETE, IMPORT, EXPORT
  entity_type   VARCHAR(64),
  entity_id     VARCHAR(64),
  before_value  JSONB,
  after_value   JSONB,
  ip_address    INET,
  user_agent    VARCHAR(512),
  request_id    VARCHAR(64),
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);

-- Tạo partition theo tháng — script tự động trong job hàng tháng
CREATE TABLE audit_log_2026_01 PARTITION OF audit_log
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
-- ... tiếp tục cho các tháng

CREATE INDEX idx_audit_user     ON audit_log(user_id);
CREATE INDEX idx_audit_entity   ON audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_occurred ON audit_log(occurred_at);

-- Auth audit riêng (không partition để giữ full history)
CREATE TABLE auth_audit_log (
  id                  BIGSERIAL PRIMARY KEY,
  occurred_at         TIMESTAMP NOT NULL DEFAULT NOW(),
  user_id             BIGINT REFERENCES users(id),
  username_attempted  VARCHAR(64),
  event_type          VARCHAR(32) NOT NULL,           -- LOGIN_SUCCESS, LOGIN_FAIL, MFA_FAIL,
                                                       -- TOKEN_REFRESH, PASSWORD_CHANGE, ACCOUNT_LOCKED
  ip_address          INET,
  user_agent          VARCHAR(512),
  failure_reason      VARCHAR(255)
);
CREATE INDEX idx_auth_audit_user      ON auth_audit_log(user_id);
CREATE INDEX idx_auth_audit_occurred  ON auth_audit_log(occurred_at);
CREATE INDEX idx_auth_audit_event     ON auth_audit_log(event_type);
```

## 8. Import job tracking

```sql
CREATE TABLE import_job (
  id              BIGSERIAL PRIMARY KEY,
  resource_type   VARCHAR(32) NOT NULL,
  file_name       VARCHAR(255),
  file_size_bytes BIGINT,
  total_rows      INT,
  status          VARCHAR(16) NOT NULL,               -- PENDING, VALIDATING, IMPORTING, SUCCESS, FAILED
  error_count     INT DEFAULT 0,
  error_report    JSONB,                              -- array of {row, column, message}
  started_at      TIMESTAMP NOT NULL DEFAULT NOW(),
  finished_at     TIMESTAMP,
  user_id         BIGINT REFERENCES users(id)
);
CREATE INDEX idx_import_job_user   ON import_job(user_id);
CREATE INDEX idx_import_job_status ON import_job(status);
```

## 9. Lưu ý cho phase sau

- **Notification (phase 3)**: `notification_template`, `notification_subscription`, `notification_outbox`. Outbox pattern để retry email/webhook.
- **Monitoring metric cache (phase 4)**: TimescaleDB extension hoặc đơn giản là bảng partition + retention 7 ngày — chỉ cache, ground truth vẫn ở Prometheus/Zabbix.
- **RCA rule (phase 6)**: `rca_rule` (DSL/JSON), `runbook` (markdown), `rca_incident` (incident → rule match → suggested cause).
- **ITSM mapping (phase 8)**: `itsm_external_link(ci_id, system, external_id, url)` map CI ↔ Jira issue / ServiceNow ticket.
- **SSO/LDAP (phase 9)**: `identity_provider`, `external_identity(user_id, idp_id, external_subject)`.

## 10. Backup & retention

- `pg_dump` daily, retention 30 ngày, lưu ngoài DB server (NAS/S3 của khách).
- `audit_log_<yyyy_mm>` partition cũ hơn 12 tháng → DETACH + dump ra parquet → drop.
- `auth_audit_log` retention 24 tháng (vì security investigation).
- `refresh_token` xóa các bản ghi `expires_at < NOW() - INTERVAL '30 days'` qua job hàng đêm.
