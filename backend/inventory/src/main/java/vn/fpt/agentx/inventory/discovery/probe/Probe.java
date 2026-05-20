package vn.fpt.agentx.inventory.discovery.probe;

import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;
import vn.fpt.agentx.inventory.discovery.entity.DiscoverySession;

import java.util.List;

/**
 * Strategy interface cho 1 loại probe (SNMP scan / SSH probe / file import).
 *
 * Pilot: chỉ implement {@link FileImportProbe} (operator paste JSON). Phase 5.5 sẽ thêm
 * {@code SnmpScanProbe} (SNMP4J) + {@code SshProbe} (sshd-mina).
 */
public interface Probe {

    DiscoverySession.ProbeType type();

    /**
     * Thực hiện probe và trả về list finding. Throw exception nếu fail toàn bộ session.
     *
     * @param session — đã có id + targetScope + credential
     * @param input  — payload thô từ controller (FILE_IMPORT: CSV/JSON; SNMP: ignored)
     */
    List<DiscoveryFinding> run(DiscoverySession session, Object input) throws Exception;
}
