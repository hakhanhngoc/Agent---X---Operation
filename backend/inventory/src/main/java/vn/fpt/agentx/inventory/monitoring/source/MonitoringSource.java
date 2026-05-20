package vn.fpt.agentx.inventory.monitoring.source;

import vn.fpt.agentx.inventory.monitoring.entity.CiHealthSnapshot;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;

import java.util.List;
import java.util.Map;

/**
 * Strategy interface cho mỗi loại monitoring backend (Zabbix, Prometheus, ...).
 *
 * Mỗi implementation:
 * 1. Khai báo {@link #supports(MonitoringSourceEntity.Type)}
 * 2. {@link #discoverTargets(MonitoringSourceEntity)} — list tất cả host/instance trên hệ thống đó
 *    để engine auto-match với CI (hostname / IP)
 * 3. {@link #fetchHealth(MonitoringSourceEntity, String)} — lấy health hiện tại của 1 target
 *    (Zabbix hostid, Prometheus instance)
 *
 * Implementation phải tự xử lý timeout + retry + auth header.
 */
public interface MonitoringSource {

    boolean supports(MonitoringSourceEntity.Type type);

    /**
     * Test connectivity + auth. Throw nếu lỗi.
     */
    void ping(MonitoringSourceEntity src) throws Exception;

    /**
     * List target có thể match với CI (dùng để auto-discover).
     * Trả về list {@link DiscoveredTarget} với hostname / IP nếu có.
     */
    List<DiscoveredTarget> discoverTargets(MonitoringSourceEntity src) throws Exception;

    /**
     * Fetch health cho 1 target cụ thể. Trả về HealthReading;
     * caller convert sang {@link CiHealthSnapshot}.
     */
    HealthReading fetchHealth(MonitoringSourceEntity src, String externalRef) throws Exception;

    record DiscoveredTarget(
            String externalRef,        // Zabbix hostid hoặc Prometheus instance
            String displayName,
            String hostname,
            String ipAddress
    ) {}

    record HealthReading(
            CiHealthSnapshot.Status status,
            CiHealthSnapshot.Severity severity,
            String message,
            Map<String, Object> metrics
    ) {
        public static HealthReading unknown(String why) {
            return new HealthReading(CiHealthSnapshot.Status.UNKNOWN,
                    CiHealthSnapshot.Severity.INFO, why, Map.of());
        }
    }
}
