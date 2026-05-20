package vn.fpt.agentx.inventory.discovery.probe;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;
import vn.fpt.agentx.inventory.discovery.entity.DiscoverySession;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * FILE_IMPORT + MANUAL_BATCH probe — input là JSON array các bản ghi finding:
 *
 * <pre>
 * [
 *   { "type":"SERVER","hostname":"srv01","ip":"10.0.1.5","serial":"ABC123",
 *     "vendor":"Dell","model":"R740","fingerprint":{ ... } }
 * ]
 * </pre>
 *
 * Type chấp nhận: SERVER / NETWORK_DEVICE / STORAGE / OTHER.
 *
 * Pilot mục đích: cho phép sysadmin chạy SNMP/Nmap bên ngoài → export JSON → import vào
 * CMDB. Phase 5.5 sẽ thêm probe chạy SNMP scan trực tiếp.
 */
@Component
@RequiredArgsConstructor
public class FileImportProbe implements Probe {

    private final ObjectMapper objectMapper;

    @Override
    public DiscoverySession.ProbeType type() { return DiscoverySession.ProbeType.FILE_IMPORT; }

    @Override
    public List<DiscoveryFinding> run(DiscoverySession session, Object input) throws Exception {
        if (input == null) return List.of();
        List<Map<String, Object>> rows = parseRows(input);
        List<DiscoveryFinding> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            DiscoveryFinding f = new DiscoveryFinding();
            f.setSessionId(session.getId());
            f.setFindingType(parseFindingType(row.get("type")));
            f.setHostname(string(row.get("hostname")));
            f.setFqdn(string(row.get("fqdn")));
            f.setIp(string(row.get("ip")));
            f.setMac(string(row.get("mac")));
            f.setSerialNumber(string(row.get("serial")));
            f.setVendor(string(row.get("vendor")));
            f.setModel(string(row.get("model")));
            @SuppressWarnings("unchecked")
            Map<String, Object> fp = (Map<String, Object>) row.getOrDefault("fingerprint", new HashMap<>());
            f.setFingerprint(fp);
            f.setCreatedAt(Instant.now());
            out.add(f);
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> parseRows(Object input) throws Exception {
        if (input instanceof List<?> l) return (List<Map<String, Object>>) l;
        if (input instanceof String s) {
            return objectMapper.readValue(s, new TypeReference<List<Map<String, Object>>>() {});
        }
        // Best-effort JSON re-serialize
        String json = objectMapper.writeValueAsString(input);
        return objectMapper.readValue(json, new TypeReference<List<Map<String, Object>>>() {});
    }

    private DiscoveryFinding.FindingType parseFindingType(Object v) {
        if (v == null) return DiscoveryFinding.FindingType.OTHER;
        String s = v.toString().toUpperCase();
        try { return DiscoveryFinding.FindingType.valueOf(s); }
        catch (IllegalArgumentException e) { return DiscoveryFinding.FindingType.OTHER; }
    }

    private String string(Object v) {
        if (v == null) return null;
        String s = v.toString().trim();
        return s.isEmpty() ? null : s;
    }
}
