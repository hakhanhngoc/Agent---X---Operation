package vn.fpt.agentx.inventory.discovery.probe;

import org.springframework.stereotype.Component;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryFinding;
import vn.fpt.agentx.inventory.discovery.entity.DiscoverySession;

import java.util.List;

/**
 * Stub SSH probe — pilot chưa có sshd-mina. Phase 5.5 implement: ssh vào host, chạy
 * lệnh thu thập hostname/OS/CPU/RAM/disk/packages.
 */
@Component
public class StubSshProbe implements Probe {

    @Override
    public DiscoverySession.ProbeType type() { return DiscoverySession.ProbeType.SSH_PROBE; }

    @Override
    public List<DiscoveryFinding> run(DiscoverySession session, Object input) {
        throw new UnsupportedOperationException(
                "SSH_PROBE chưa được implement ở pilot. Dùng FILE_IMPORT để upload JSON kết quả từ tool ngoài.");
    }
}
