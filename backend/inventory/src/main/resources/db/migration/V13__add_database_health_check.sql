-- V13: Health Check cho Database CMDB
--
-- Thêm vào ci_database:
--  - db_monitoring_username       : DB user read-only cho monitoring (vd "monitoring")
--  - db_monitoring_password_encrypted : encrypted password (cùng pattern V12)
--  - db_topology                  : pg_streaming_replication, mariadb_galera, ...
--  - db_cluster_name              : nhóm các DB CI thuộc cùng cluster
--                                   (vd "PROD-BILLING-RAC")
--  - db_role_in_cluster           : pg_primary, galera_node, mysql_master, ...
--
-- Khi user trigger health-check trên 1 CI:
--  - Nếu db_cluster_name = NULL → standalone check (1 node)
--  - Nếu có cluster_name → BE query tất cả CI cùng cluster_name → cluster check

ALTER TABLE ci_database
    ADD COLUMN db_monitoring_username              VARCHAR(64),
    ADD COLUMN db_monitoring_password_encrypted    TEXT,
    ADD COLUMN db_topology                         VARCHAR(48),
    ADD COLUMN db_cluster_name                     VARCHAR(128),
    ADD COLUMN db_role_in_cluster                  VARCHAR(48),
    ADD COLUMN db_expected_cluster_size            INTEGER,
    ADD CONSTRAINT chk_db_topology CHECK (
        db_topology IS NULL OR db_topology IN (
            'oracle_standalone', 'oracle_rac', 'oracle_dataguard', 'oracle_rac_dataguard',
            'pg_standalone', 'pg_streaming_replication', 'pg_patroni', 'pg_citus',
            'mysql_standalone', 'mysql_master_slave', 'mysql_master_master',
            'mysql_group_replication', 'mysql_innodb_cluster',
            'mariadb_standalone', 'mariadb_master_slave', 'mariadb_galera',
            'mariadb_maxscale_galera'
        )
    ),
    ADD CONSTRAINT chk_db_expected_cluster_size
        CHECK (db_expected_cluster_size IS NULL OR db_expected_cluster_size >= 1);

CREATE INDEX idx_ci_database_cluster_name ON ci_database (db_cluster_name)
    WHERE db_cluster_name IS NOT NULL;

COMMENT ON COLUMN ci_database.db_monitoring_username IS 'DB user read-only cho health check agent';
COMMENT ON COLUMN ci_database.db_monitoring_password_encrypted IS 'Encrypted DB password — phase 9 migrate sang Vault';
COMMENT ON COLUMN ci_database.db_topology IS 'Topology của cluster mà CI này thuộc về';
COMMENT ON COLUMN ci_database.db_cluster_name IS 'Tên cluster để group nhiều DB CI thành 1 cluster check';
COMMENT ON COLUMN ci_database.db_role_in_cluster IS 'Role của node trong cluster (pg_primary, galera_node, ...)';
COMMENT ON COLUMN ci_database.db_expected_cluster_size IS 'Số node mong đợi trong cluster để detect missing nodes';

-- Permissions
INSERT INTO permission (code, description) VALUES
    ('db.health_check.read',   'Xem health check report của Database CI'),
    ('db.health_check.run',    'Chạy health check trên Database CI / cluster'),
    ('db.health_check.config', 'Cấu hình monitoring credential cho Database CI')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r CROSS JOIN permission p
WHERE r.code = 'ADMIN'
  AND p.code IN ('db.health_check.read', 'db.health_check.run', 'db.health_check.config')
ON CONFLICT DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r CROSS JOIN permission p
WHERE r.code = 'OWNER'
  AND p.code IN ('db.health_check.read', 'db.health_check.run')
ON CONFLICT DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r CROSS JOIN permission p
WHERE r.code = 'VIEWER'
  AND p.code IN ('db.health_check.read')
ON CONFLICT DO NOTHING;
