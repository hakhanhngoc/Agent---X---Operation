-- V16: Inventory Discovery match — thêm cột container_name vào ci_application
-- để phân biệt nhiều Docker container cùng (host, port, install_path) nhưng
-- khác container_name (vd cùng compose project + cùng image expose port khác
-- replica → cùng working_dir nhưng tên khác).
--
-- Match logic (4-key) khi container_name có giá trị; degrade về 3-key cũ
-- (host, port, install_path) cho non-CONTAINER app (nginx native, etc.) —
-- COALESCE('') ở repo query để NULL=NULL match.

ALTER TABLE ci_application
    ADD COLUMN container_name VARCHAR(255);

COMMENT ON COLUMN ci_application.container_name IS
    'Tên Docker container — chỉ set khi app deploy qua container; định danh thứ 4 trong discovery match';

-- Drop old 3-key index + tạo lại 4-key index (install_path most-discriminating đứng trước,
-- container_name thứ 2 vì cũng rất unique cho Docker app).
DROP INDEX IF EXISTS idx_ci_application_match;

CREATE INDEX idx_ci_application_match
    ON ci_application (install_path, container_name, host, port)
    WHERE install_path IS NOT NULL;
