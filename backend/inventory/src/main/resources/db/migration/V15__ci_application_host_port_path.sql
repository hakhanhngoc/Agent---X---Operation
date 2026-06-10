-- V15: Sprint B (Inventory Discovery match) — thêm 3 cột định danh instance
-- vào ci_application: host + port + install_path. Phục vụ logic 3-key strict
-- match ở /inventory/discovery.
--
-- Lý do denormalize host vào ci_application (giống ci_database) thay vì traverse
-- ci_relationship: query match đơn giản, performance ổn, không phải hard requirement
-- giữ relationship lên-tới-date (relationships có thể đại diện cluster span nhiều
-- server, không phải primary host).

ALTER TABLE ci_application
    ADD COLUMN host          VARCHAR(255),
    ADD COLUMN port          INTEGER,
    ADD COLUMN install_path  VARCHAR(1024),
    ADD CONSTRAINT chk_ci_application_port
        CHECK (port IS NULL OR (port >= 1 AND port <= 65535));

-- Composite index phục vụ query match (sprint B): (install_path, host, port).
-- Most-discriminating order: install_path (file path thường unique) trước, sau
-- đó host + port. Partial WHERE chỉ filter install_path IS NOT NULL — KHÔNG filter
-- deleted_at vì cột đó nằm ở table cha `ci` (JPA JOINED inheritance, V1), không
-- truy cập được từ index trên ci_application. Query match strict yêu cầu
-- install_path non-null nên partial index vẫn hữu dụng.
CREATE INDEX idx_ci_application_match
    ON ci_application (install_path, host, port)
    WHERE install_path IS NOT NULL;

COMMENT ON COLUMN ci_application.host IS 'Primary host (IP/hostname) nơi app deployed — dùng cho discovery match';
COMMENT ON COLUMN ci_application.port IS 'TCP listening port chính của app (1-65535)';
COMMENT ON COLUMN ci_application.install_path IS 'Đường dẫn cài đặt / executable path (systemd ExecStart, Windows ImagePath)';
