package vn.fpt.agentx.inventory.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.service.MfaService;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.dto.server.CiServerCreateRequest;
import vn.fpt.agentx.inventory.dto.server.CiServerResponse;
import vn.fpt.agentx.inventory.dto.server.CiServerUpdateRequest;
import vn.fpt.agentx.inventory.entity.CiServer;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiServerRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.time.Instant;
import java.util.HashMap;

@Service
@RequiredArgsConstructor
public class CiServerService {

    private final CiServerRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;
    // Reuse AES-GCM của MfaService cho SSH password — cùng AES-256 key từ AppProperties.
    // Phase 9 sẽ tách `SecretEncryptionService` riêng + migrate sang Vault.
    private final MfaService mfaService;

    @Transactional(readOnly = true)
    public Page<CiServerResponse> search(CiSearchFilter filter, Pageable pageable) {
        Specification<CiServer> spec = CiSpecifications.all(
                CiSpecifications.<CiServer>notDeleted(),
                CiSpecifications.<CiServer>status(filter.statuses()),
                CiSpecifications.<CiServer>environment(filter.environments()),
                CiSpecifications.<CiServer>criticality(filter.criticality()),
                CiSpecifications.<CiServer>ownedBy(filter.ownerId()),
                CiSpecifications.<CiServer>tagNames(filter.tags()),
                CiSpecifications.<CiServer>fullText(filter.q())
        );
        return repo.findAll(spec, pageable).map(CiServerResponse::from);
    }

    @Transactional(readOnly = true)
    public CiServerResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(CiServerResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("server", id));
    }

    @Transactional
    public CiServerResponse create(CiServerCreateRequest req) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiServer s = new CiServer();
        s.setCode(req.code());
        applyCommon(s, req.name(), req.description(), req.status(), req.environment(),
                req.businessCriticality(), req.technicalOwnerId(), req.businessOwnerId(),
                req.vendor(), req.vendorContact(), req.goLiveDate(), req.warrantyExpiryDate(),
                req.costMonthly(), req.extraAttributes());
        applyServerFields(s, req);
        if (req.tags() != null) s.setTags(tagService.resolveOrCreate(req.tags()));
        return CiServerResponse.from(repo.save(s));
    }

    @Transactional
    public CiServerResponse update(Long id, CiServerUpdateRequest req) {
        CiServer s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("server", id));
        applyCommon(s, req.name(), req.description(), req.status(), req.environment(),
                req.businessCriticality(), req.technicalOwnerId(), req.businessOwnerId(),
                req.vendor(), req.vendorContact(), req.goLiveDate(), req.warrantyExpiryDate(),
                req.costMonthly(), req.extraAttributes());
        applyServerFieldsUpdate(s, req);
        if (req.tags() != null) s.setTags(tagService.resolveOrCreate(req.tags()));
        return CiServerResponse.from(repo.save(s));
    }

    @Transactional
    public void softDelete(Long id) {
        CiServer s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("server", id));
        s.setDeletedAt(Instant.now());
        repo.save(s);
    }

    private void applyCommon(CiServer s, String name, String description, CiStatus status,
                             vn.fpt.agentx.inventory.entity.Environment env,
                             vn.fpt.agentx.inventory.entity.BusinessCriticality crit,
                             Long techOwner, Long bizOwner,
                             String vendor, String vendorContact,
                             java.time.LocalDate goLive, java.time.LocalDate warrantyExpiry,
                             java.math.BigDecimal cost, java.util.Map<String, Object> extra) {
        if (name != null) s.setName(name);
        if (description != null) s.setDescription(description);
        if (status != null) s.setStatus(status);
        if (env != null) s.setEnvironment(env);
        if (crit != null) s.setBusinessCriticality(crit);
        if (techOwner != null) s.setTechnicalOwnerId(techOwner);
        if (bizOwner != null) s.setBusinessOwnerId(bizOwner);
        if (vendor != null) s.setVendor(vendor);
        if (vendorContact != null) s.setVendorContact(vendorContact);
        if (goLive != null) s.setGoLiveDate(goLive);
        if (warrantyExpiry != null) s.setWarrantyExpiryDate(warrantyExpiry);
        if (cost != null) s.setCostMonthly(cost);
        if (extra != null) s.setExtraAttributes(new HashMap<>(extra));
    }

    private void applyServerFields(CiServer s, CiServerCreateRequest r) {
        s.setHostname(r.hostname());
        s.setFqdn(r.fqdn());
        s.setIpPrivate(r.ipPrivate());
        s.setIpPublic(r.ipPublic());
        s.setMacAddress(r.macAddress());
        s.setServerType(r.serverType());
        s.setManufacturer(r.manufacturer());
        s.setModel(r.model());
        s.setSerialNumber(r.serialNumber());
        s.setCpuCores(r.cpuCores());
        s.setCpuModel(r.cpuModel());
        s.setRamGb(r.ramGb());
        s.setDiskTotalGb(r.diskTotalGb());
        s.setDiskType(r.diskType());
        s.setOsName(r.osName());
        s.setOsVersion(r.osVersion());
        s.setKernelVersion(r.kernelVersion());
        s.setArchitecture(r.architecture());
        s.setHypervisor(r.hypervisor());
        s.setClusterName(r.clusterName());
        s.setDatacenter(r.datacenter());
        s.setRack(r.rack());
        s.setRackUnit(r.rackUnit());
        s.setPatchLevel(r.patchLevel());
        s.setInstallDate(r.installDate());
        // SSH credentials
        s.setSshPort(r.sshPort());
        s.setSshUsername(r.sshUsername());
        s.setSshAuthMethod(r.sshAuthMethod());
        s.setSshKeyPath(r.sshKeyPath());
        if (r.sshPassword() != null && !r.sshPassword().isBlank()) {
            s.setSshPasswordEncrypted(mfaService.encryptSecret(r.sshPassword()));
        }
    }

    private void applyServerFieldsUpdate(CiServer s, CiServerUpdateRequest r) {
        if (r.hostname() != null) s.setHostname(r.hostname());
        if (r.fqdn() != null) s.setFqdn(r.fqdn());
        if (r.ipPrivate() != null) s.setIpPrivate(r.ipPrivate());
        if (r.ipPublic() != null) s.setIpPublic(r.ipPublic());
        if (r.macAddress() != null) s.setMacAddress(r.macAddress());
        if (r.serverType() != null) s.setServerType(r.serverType());
        if (r.manufacturer() != null) s.setManufacturer(r.manufacturer());
        if (r.model() != null) s.setModel(r.model());
        if (r.serialNumber() != null) s.setSerialNumber(r.serialNumber());
        if (r.cpuCores() != null) s.setCpuCores(r.cpuCores());
        if (r.cpuModel() != null) s.setCpuModel(r.cpuModel());
        if (r.ramGb() != null) s.setRamGb(r.ramGb());
        if (r.diskTotalGb() != null) s.setDiskTotalGb(r.diskTotalGb());
        if (r.diskType() != null) s.setDiskType(r.diskType());
        if (r.osName() != null) s.setOsName(r.osName());
        if (r.osVersion() != null) s.setOsVersion(r.osVersion());
        if (r.kernelVersion() != null) s.setKernelVersion(r.kernelVersion());
        if (r.architecture() != null) s.setArchitecture(r.architecture());
        if (r.hypervisor() != null) s.setHypervisor(r.hypervisor());
        if (r.clusterName() != null) s.setClusterName(r.clusterName());
        if (r.datacenter() != null) s.setDatacenter(r.datacenter());
        if (r.rack() != null) s.setRack(r.rack());
        if (r.rackUnit() != null) s.setRackUnit(r.rackUnit());
        if (r.patchLevel() != null) s.setPatchLevel(r.patchLevel());
        if (r.installDate() != null) s.setInstallDate(r.installDate());
        // SSH credentials — sshPassword: null = giữ nguyên, "" = xoá, chuỗi mới = update
        if (r.sshPort() != null) s.setSshPort(r.sshPort());
        if (r.sshUsername() != null) s.setSshUsername(r.sshUsername());
        if (r.sshAuthMethod() != null) s.setSshAuthMethod(r.sshAuthMethod());
        if (r.sshKeyPath() != null) s.setSshKeyPath(r.sshKeyPath());
        if (r.sshPassword() != null) {
            s.setSshPasswordEncrypted(
                    r.sshPassword().isEmpty() ? null : mfaService.encryptSecret(r.sshPassword()));
        }
    }

    /**
     * Trả danh sách identifier hosts của server (ipPrivate, ipPublic, hostname) —
     * filter null, deduplicate. Dùng cho /inventory/discovery match-discovered
     * để tìm CI DB có host khớp với 1 trong các IPs/hostname của server scan.
     */
    @Transactional(readOnly = true)
    public java.util.List<String> getServerHosts(Long id) {
        CiServer s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("server", id));
        java.util.LinkedHashSet<String> hosts = new java.util.LinkedHashSet<>();
        if (s.getIpPrivate() != null && !s.getIpPrivate().isBlank()) hosts.add(s.getIpPrivate());
        if (s.getIpPublic() != null && !s.getIpPublic().isBlank()) hosts.add(s.getIpPublic());
        if (s.getHostname() != null && !s.getHostname().isBlank()) hosts.add(s.getHostname());
        return new java.util.ArrayList<>(hosts);
    }

    /**
     * Build {@link ServerHealthSshConfig} dùng cho Health Check Agent.
     * Trả null nếu CI chưa cấu hình đầy đủ.
     */
    @Transactional(readOnly = true)
    public ServerHealthSshConfig getSshConfig(Long id) {
        CiServer s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("server", id));
        if (s.getSshUsername() == null || s.getSshAuthMethod() == null) return null;
        if (s.getIpPrivate() == null && s.getIpPublic() == null) return null;
        String password = null;
        if ("PASSWORD".equals(s.getSshAuthMethod())) {
            if (s.getSshPasswordEncrypted() == null) return null;
            password = mfaService.decryptSecret(s.getSshPasswordEncrypted());
        } else if ("SSH_KEY".equals(s.getSshAuthMethod())) {
            if (s.getSshKeyPath() == null) return null;
        }
        String ip = s.getIpPrivate() != null ? s.getIpPrivate() : s.getIpPublic();
        String osType = s.getOsName() != null && s.getOsName().toLowerCase().contains("windows")
                ? "windows" : "linux";
        return new ServerHealthSshConfig(
                ip, osType, s.getHostname(),
                s.getSshPort() != null ? s.getSshPort() : 22,
                s.getSshUsername(), s.getSshAuthMethod(),
                s.getSshKeyPath(), password
        );
    }

    /**
     * Snapshot SSH config phục vụ Health Check Agent — password đã decrypt, KHÔNG log,
     * KHÔNG đưa ra ngoài bằng response controller.
     */
    public record ServerHealthSshConfig(
            String ip,
            String osType,
            String hostname,
            Integer sshPort,
            String sshUsername,
            String sshAuthMethod,
            String sshKeyPath,
            String sshPassword
    ) {}
}
