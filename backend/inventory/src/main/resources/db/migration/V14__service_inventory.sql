-- =============================================================================
-- V14 — Service Inventory (TMF638-lite)
--
-- Mục tiêu: bổ sung layer Service đứng giữa Customer/Product và Resource (CI).
-- Theo TM Forum SID:
--   Customer  →  Product  →  Customer-Facing Service (CFS)
--                              ↓ composed of
--                            Resource-Facing Service (RFS)
--                              ↓ realized by
--                            Resource / CI  (đã có sẵn ở project này)
--
-- Tables:
--   1. service_specification   — catalog/blueprint (TMF634 lite)
--   2. service                 — instance (CFS hoặc RFS)
--   3. service_ci_link         — M-M Service × CI (resources realizing the service)
--   4. service_relationship    — parent/child Service × Service (DAG)
--   5. service_state_history   — log mỗi transition state
--   6. service_sla_history     — uptime roll-up (daily), phục vụ breach detection
--   7. permissions seed
-- =============================================================================

-- ---------- 1. SERVICE SPECIFICATION ----------
CREATE TABLE service_specification (
    id                  BIGSERIAL    PRIMARY KEY,
    code                VARCHAR(64)  NOT NULL UNIQUE,
    name                VARCHAR(255) NOT NULL,
    description         TEXT,
    spec_type           VARCHAR(16)  NOT NULL,                   -- CFS | RFS
    category            VARCHAR(64),                              -- "Connectivity", "Voice", "5G Slice"...
    version_label       VARCHAR(32)  DEFAULT '1.0',               -- spec version
    is_bundle           BOOLEAN      NOT NULL DEFAULT FALSE,      -- spec gộp nhiều spec con (TMF634)
    characteristics_schema JSONB     NOT NULL DEFAULT '{}'::jsonb,-- JSON Schema mô tả params
    default_sla_target_pct NUMERIC(5,2),                          -- target uptime mặc định (vd 99.9)
    is_active           BOOLEAN      NOT NULL DEFAULT TRUE,
    tags                JSONB        NOT NULL DEFAULT '[]'::jsonb,
    created_at          TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by          BIGINT       REFERENCES users(id),
    updated_at          TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by          BIGINT       REFERENCES users(id),
    deleted_at          TIMESTAMP,
    version             BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT chk_spec_type        CHECK (spec_type IN ('CFS','RFS')),
    CONSTRAINT chk_spec_sla_range   CHECK (default_sla_target_pct IS NULL
                                           OR (default_sla_target_pct >= 0 AND default_sla_target_pct <= 100))
);
CREATE INDEX idx_spec_type_active ON service_specification(spec_type, is_active) WHERE deleted_at IS NULL;
COMMENT ON TABLE service_specification IS 'V14 — TMF634 ServiceSpecification catalog (CFS/RFS templates)';

-- ---------- 2. SERVICE ----------
CREATE TABLE service (
    id                    BIGSERIAL    PRIMARY KEY,
    code                  VARCHAR(64)  NOT NULL UNIQUE,            -- SVC-INET-12345
    name                  VARCHAR(255) NOT NULL,
    description           TEXT,
    service_type          VARCHAR(16)  NOT NULL,                   -- CFS | RFS
    state                 VARCHAR(16)  NOT NULL DEFAULT 'PLANNED', -- PLANNED|DESIGNED|RESERVED|ACTIVE|SUSPENDED|TERMINATED
    specification_id      BIGINT       REFERENCES service_specification(id),  -- nullable, FK to catalog
    customer_name         VARCHAR(255),                            -- pilot: free text. Phase 10 → customer table
    customer_ref          VARCHAR(128),                            -- mã KH bên ngoài (CRM)
    business_criticality  VARCHAR(16),                             -- CRITICAL|HIGH|MEDIUM|LOW
    sla_target_pct        NUMERIC(5,2),                            -- override spec default
    sla_current_pct       NUMERIC(5,2),                            -- computed by daily job
    health_status         VARCHAR(16)  NOT NULL DEFAULT 'UNKNOWN', -- UP|DEGRADED|OUTAGE|UNKNOWN (cached aggregate)
    start_date            DATE,                                    -- activation date
    end_date              DATE,                                    -- termination date
    technical_owner_id    BIGINT       REFERENCES users(id),
    business_owner_id     BIGINT       REFERENCES users(id),
    characteristics       JSONB        NOT NULL DEFAULT '{}'::jsonb, -- instance params (vd {"bandwidth_mbps":100,"vlan":234})
    tags                  JSONB        NOT NULL DEFAULT '[]'::jsonb,
    notes                 TEXT,
    created_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by            BIGINT       REFERENCES users(id),
    updated_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_by            BIGINT       REFERENCES users(id),
    deleted_at            TIMESTAMP,
    version               BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT chk_service_type      CHECK (service_type IN ('CFS','RFS')),
    CONSTRAINT chk_service_state     CHECK (state IN
        ('PLANNED','DESIGNED','RESERVED','ACTIVE','SUSPENDED','TERMINATED')),
    CONSTRAINT chk_service_crit      CHECK (business_criticality IS NULL
        OR business_criticality IN ('CRITICAL','HIGH','MEDIUM','LOW')),
    CONSTRAINT chk_service_health    CHECK (health_status IN ('UP','DEGRADED','OUTAGE','UNKNOWN')),
    CONSTRAINT chk_service_sla       CHECK (sla_target_pct IS NULL
        OR (sla_target_pct >= 0 AND sla_target_pct <= 100)),
    CONSTRAINT chk_service_dates     CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE INDEX idx_service_type_state  ON service(service_type, state) WHERE deleted_at IS NULL;
CREATE INDEX idx_service_customer    ON service(customer_name) WHERE customer_name IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_service_spec        ON service(specification_id);
CREATE INDEX idx_service_health      ON service(health_status) WHERE deleted_at IS NULL;
COMMENT ON TABLE service IS 'V14 — Service instance (CFS/RFS). FE phân biệt qua service_type.';

-- ---------- 3. SERVICE_CI_LINK (M-M Service × CI) ----------
CREATE TABLE service_ci_link (
    id            BIGSERIAL   PRIMARY KEY,
    service_id    BIGINT      NOT NULL REFERENCES service(id) ON DELETE CASCADE,
    ci_id         BIGINT      NOT NULL REFERENCES ci(id) ON DELETE CASCADE,
    role          VARCHAR(32) NOT NULL DEFAULT 'USES',           -- HOSTS|USES|DEPENDS_ON|PROVIDES
    notes         TEXT,
    created_at    TIMESTAMP   NOT NULL DEFAULT NOW(),
    created_by    BIGINT      REFERENCES users(id),
    deleted_at    TIMESTAMP,
    CONSTRAINT uk_service_ci         UNIQUE (service_id, ci_id, role),
    CONSTRAINT chk_service_ci_role   CHECK (role IN ('HOSTS','USES','DEPENDS_ON','PROVIDES'))
);
CREATE INDEX idx_service_ci_service ON service_ci_link(service_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_service_ci_ci      ON service_ci_link(ci_id) WHERE deleted_at IS NULL;
COMMENT ON TABLE service_ci_link IS 'V14 — Service realized by Resource (CI). 1 service có thể link nhiều CI với roles khác nhau.';

-- ---------- 4. SERVICE_RELATIONSHIP (DAG Service × Service) ----------
CREATE TABLE service_relationship (
    id              BIGSERIAL    PRIMARY KEY,
    parent_id       BIGINT       NOT NULL REFERENCES service(id) ON DELETE CASCADE,
    child_id        BIGINT       NOT NULL REFERENCES service(id) ON DELETE CASCADE,
    relation_type   VARCHAR(32)  NOT NULL DEFAULT 'COMPOSED_OF', -- COMPOSED_OF|DEPENDS_ON
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by      BIGINT       REFERENCES users(id),
    CONSTRAINT uk_service_rel        UNIQUE (parent_id, child_id, relation_type),
    CONSTRAINT chk_service_rel_self  CHECK (parent_id <> child_id),
    CONSTRAINT chk_service_rel_type  CHECK (relation_type IN ('COMPOSED_OF','DEPENDS_ON'))
);
CREATE INDEX idx_service_rel_parent ON service_relationship(parent_id);
CREATE INDEX idx_service_rel_child  ON service_relationship(child_id);
COMMENT ON TABLE service_relationship IS 'V14 — DAG cha-con Service. COMPOSED_OF: CFS gồm RFS. Cycle check ở app layer.';

-- ---------- 5. SERVICE_STATE_HISTORY ----------
CREATE TABLE service_state_history (
    id            BIGSERIAL   PRIMARY KEY,
    service_id    BIGINT      NOT NULL REFERENCES service(id) ON DELETE CASCADE,
    from_state    VARCHAR(16),
    to_state      VARCHAR(16) NOT NULL,
    reason        TEXT,
    occurred_at   TIMESTAMP   NOT NULL DEFAULT NOW(),
    occurred_by   BIGINT      REFERENCES users(id),
    forced        BOOLEAN     NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_svc_state_history ON service_state_history(service_id, occurred_at DESC);
COMMENT ON TABLE service_state_history IS 'V14 — log mỗi transition state. forced=true khi ADMIN bypass state machine.';

-- ---------- 6. SERVICE_SLA_HISTORY (daily roll-up) ----------
CREATE TABLE service_sla_history (
    id               BIGSERIAL    PRIMARY KEY,
    service_id       BIGINT       NOT NULL REFERENCES service(id) ON DELETE CASCADE,
    period_start     TIMESTAMP    NOT NULL,
    period_end       TIMESTAMP    NOT NULL,
    uptime_seconds   BIGINT       NOT NULL,
    downtime_seconds BIGINT       NOT NULL,
    sla_actual_pct   NUMERIC(5,2) NOT NULL,
    sla_target_pct   NUMERIC(5,2),
    breached         BOOLEAN      NOT NULL DEFAULT FALSE,
    notes            TEXT,
    created_at       TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_sla_history_period UNIQUE (service_id, period_start, period_end),
    CONSTRAINT chk_sla_actual_range  CHECK (sla_actual_pct >= 0 AND sla_actual_pct <= 100),
    CONSTRAINT chk_sla_period        CHECK (period_end > period_start)
);
CREATE INDEX idx_sla_history_svc       ON service_sla_history(service_id, period_start DESC);
CREATE INDEX idx_sla_history_breached  ON service_sla_history(service_id, breached) WHERE breached = TRUE;
COMMENT ON TABLE service_sla_history IS 'V14 — daily SLA roll-up. Job tính uptime % từ CI health snapshot history.';

-- ---------- 7. PERMISSIONS ----------
INSERT INTO permission (code, description) VALUES
    ('service.read',            'Xem Service Inventory'),
    ('service.write',           'Tạo/sửa Service instance'),
    ('service.delete',          'Xóa Service instance'),
    ('service.transition',      'Đổi state Service'),
    ('service.admin',           'Quản lý Service Catalog (Specification)')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'ADMIN' AND p.code IN
    ('service.read','service.write','service.delete','service.transition','service.admin')
ON CONFLICT DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'OWNER' AND p.code IN
    ('service.read','service.write','service.transition')
ON CONFLICT DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'VIEWER' AND p.code IN ('service.read')
ON CONFLICT DO NOTHING;
