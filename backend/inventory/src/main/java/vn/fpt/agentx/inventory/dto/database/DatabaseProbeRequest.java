package vn.fpt.agentx.inventory.dto.database;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

/**
 * Request từ form "Lấy cấu hình tự động" trên trang khai báo Database CI.
 *
 * DB chưa tồn tại trong CMDB tại thời điểm này → credential do FE truyền lên
 * (không lookup). KHÔNG persist bất kỳ field nào.
 */
public record DatabaseProbeRequest(
        @NotBlank String engine,          // POSTGRESQL / MYSQL / MARIADB / ORACLE
        @NotBlank String host,
        @Min(1) @Max(65535) Integer port,
        String database,                  // Tên DB (PG cần; MySQL/Oracle optional)
        @NotBlank String username,        // Monitoring read-only user
        @NotBlank String password,
        // Oracle-specific
        String serviceName,
        String sid
) {
    /** Default port theo engine nếu user không nhập. */
    public Integer portOrDefault() {
        if (port != null) return port;
        return switch (engine == null ? "" : engine.toUpperCase()) {
            case "POSTGRESQL" -> 5432;
            case "MYSQL", "MARIADB" -> 3306;
            case "ORACLE" -> 1521;
            default -> null;
        };
    }
}
