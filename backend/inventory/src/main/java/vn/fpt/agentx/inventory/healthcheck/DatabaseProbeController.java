package vn.fpt.agentx.inventory.healthcheck;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.inventory.dto.database.DatabaseProbeRequest;

/**
 * Endpoint phục vụ button "Lấy cấu hình tự động" trên form khai báo Database CI.
 *
 * Khác {@link DatabaseHealthCheckController} (probe theo {id} đã lưu CMDB),
 * controller này nhận credential trực tiếp từ FE vì DB CHƯA tồn tại lúc khai báo.
 */
@RestController
@RequestMapping("/api/v1/inventory/databases/probe")
@RequiredArgsConstructor
public class DatabaseProbeController {

    private final DatabaseHealthCheckClient client;
    private final ObjectMapper objectMapper;

    @PostMapping
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public JsonNode probe(@Valid @RequestBody DatabaseProbeRequest req) {
        String engine = (req.engine() == null ? "" : req.engine().toUpperCase());
        String dbType = switch (engine) {
            case "POSTGRESQL" -> "postgresql";
            case "MYSQL" -> "mysql";
            case "MARIADB" -> "mariadb";
            case "ORACLE" -> "oracle";
            default -> throw new BusinessException("db.probe.unsupported_engine");
        };

        ObjectNode body = objectMapper.createObjectNode();
        body.put("db_type", dbType);
        body.put("host", req.host());
        Integer port = req.portOrDefault();
        if (port != null) body.put("port", port);
        if (req.database() != null && !req.database().isBlank()) {
            body.put("database", req.database());
        }
        body.put("username", req.username());
        body.put("password", req.password());
        if (req.serviceName() != null && !req.serviceName().isBlank()) {
            body.put("service_name", req.serviceName());
        }
        if (req.sid() != null && !req.sid().isBlank()) {
            body.put("sid", req.sid());
        }
        return client.probe(body);
    }
}
