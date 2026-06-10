-- V17: Application Agent health check profile (Phase C).
-- Mỗi CiApplication chọn 1 profile (Spring Actuator / Node /...) + JSONB config:
--   - profile-specific options (vd actuator_path, basic_auth_user, expected_components)
--   - "extras" array cross-cutting (vd DNS_RESOLVE)
-- Default profile = GENERIC_HTTP (giữ behavior hiện tại — chỉ HTTP/TCP).

ALTER TABLE ci_application
    ADD COLUMN health_check_profile VARCHAR(32);

ALTER TABLE ci_application
    ADD COLUMN health_check_config JSONB;

COMMENT ON COLUMN ci_application.health_check_profile IS
    'Profile health check: GENERIC_HTTP | SPRING_BOOT_ACTUATOR | NODE_HEALTH_JSON | NGINX_STATUS | WEB_PAGE_ASSERT | REST_API_MULTI | TOMCAT_MANAGER | PROMETHEUS_METRICS. NULL = GENERIC_HTTP.';

COMMENT ON COLUMN ci_application.health_check_config IS
    'JSON config theo profile + array "extras" cho cross-cutting check. Ví dụ: {"actuator_path":"/actuator/health","basic_auth_user":"u","extras":[{"type":"DNS_RESOLVE"}]}.';
