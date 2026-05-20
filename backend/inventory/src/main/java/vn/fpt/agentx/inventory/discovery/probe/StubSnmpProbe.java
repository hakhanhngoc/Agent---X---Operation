package vn.fpt.agentx.inventory.discovery.probe;

import org.springframework.stereotype.Component;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;
import vn.fpt.agentx.inventory.discovery.entity.DiscoverySession;

import java.util.List;

/**
 * Stub cho SNMP scan — pilot chưa có SNMP4J. Khi user gọi probe SNMP_SCAN, sẽ throw
 * UnsupportedOperationException + log gợi ý dùng FILE_IMPORT.
 *
 * Phase 5.5 sẽ implement thật: SNMP4J scan CIDR, query OID chuẩn (sysName, sysDescr, ifTable).
 */
@Component
public class StubSnmpProbe implements Probe {

    @Override
    public DiscoverySession.ProbeType type() { return DiscoverySession.ProbeType.SNMP_SCAN; }

    @Override
    public List<DiscoveryFinding> run(DiscoverySession session, Object input) {
        throw new UnsupportedOperationException(
                "SNMP_SCAN chưa được implement ở pilot. Dùng FILE_IMPORT để upload JSON kết quả từ tool ngoài.");
    }
}
