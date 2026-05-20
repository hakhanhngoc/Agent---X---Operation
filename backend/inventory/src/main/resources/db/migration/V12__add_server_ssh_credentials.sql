-- V12: SSH credentials cho Server CMDB → enable Server Health Check Agent dùng
-- thông tin trực tiếp từ CI mà không cần user nhập lại.
--
-- Lưu trữ:
--  - ssh_port           : default 22
--  - ssh_username       : SSH user (vd "monitor")
--  - ssh_auth_method    : SSH_KEY | PASSWORD
--  - ssh_key_path       : path đến private key (trên host chạy Python agent)
--  - ssh_password_encrypted : password đã mã hoá (cùng pattern mfa_secret_encrypted)
--
-- Password lưu encrypted (phase 1 — column-level, phase 9 chuyển Vault).

ALTER TABLE ci_server
    ADD COLUMN ssh_port              INTEGER,
    ADD COLUMN ssh_username          VARCHAR(64),
    ADD COLUMN ssh_auth_method       VARCHAR(16),       -- SSH_KEY | PASSWORD
    ADD COLUMN ssh_key_path          VARCHAR(255),
    ADD COLUMN ssh_password_encrypted TEXT,
    ADD CONSTRAINT chk_ssh_port_range CHECK (ssh_port IS NULL OR (ssh_port BETWEEN 1 AND 65535)),
    ADD CONSTRAINT chk_ssh_auth_method
        CHECK (ssh_auth_method IS NULL OR ssh_auth_method IN ('SSH_KEY', 'PASSWORD'));

COMMENT ON COLUMN ci_server.ssh_username IS 'SSH username dùng cho health check agent';
COMMENT ON COLUMN ci_server.ssh_auth_method IS 'SSH_KEY = dùng ssh_key_path, PASSWORD = dùng ssh_password_encrypted';
COMMENT ON COLUMN ci_server.ssh_key_path IS 'Path private key trên host chạy Python agent, không phải trên CI';
COMMENT ON COLUMN ci_server.ssh_password_encrypted IS 'Encrypted SSH password (phase 9 sẽ migrate sang Vault)';

-- Permission cho health check
INSERT INTO permission (code, description) VALUES
    ('server.health_check.read',   'Xem health check report của Server CI'),
    ('server.health_check.run',    'Chạy health check trên Server CI'),
    ('server.health_check.config', 'Cấu hình SSH credential cho Server CI')
ON CONFLICT (code) DO NOTHING;

-- Gán: ADMIN có hết, OWNER có read+run, VIEWER có read
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r CROSS JOIN permission p
WHERE r.code = 'ADMIN'
  AND p.code IN ('server.health_check.read', 'server.health_check.run', 'server.health_check.config')
ON CONFLICT DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r CROSS JOIN permission p
WHERE r.code = 'OWNER'
  AND p.code IN ('server.health_check.read', 'server.health_check.run')
ON CONFLICT DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r CROSS JOIN permission p
WHERE r.code = 'VIEWER'
  AND p.code IN ('server.health_check.read')
ON CONFLICT DO NOTHING;
