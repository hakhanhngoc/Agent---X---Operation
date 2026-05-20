package vn.fpt.agentx.inventory.dto.server;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiServer;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

public record CiServerResponse(
        Long id,
        String code,
        String name,
        String description,
        CiStatus status,
        Environment environment,
        BusinessCriticality businessCriticality,
        Long technicalOwnerId,
        Long businessOwnerId,
        String vendor,
        String vendorContact,
        LocalDate goLiveDate,
        LocalDate warrantyExpiryDate,
        BigDecimal costMonthly,
        Map<String, Object> extraAttributes,
        Set<String> tags,

        String hostname,
        String fqdn,
        String ipPrivate,
        String ipPublic,
        String macAddress,
        String serverType,
        String manufacturer,
        String model,
        String serialNumber,
        Integer cpuCores,
        String cpuModel,
        Integer ramGb,
        Integer diskTotalGb,
        String diskType,
        String osName,
        String osVersion,
        String kernelVersion,
        String architecture,
        String hypervisor,
        String clusterName,
        String datacenter,
        String rack,
        Integer rackUnit,
        String patchLevel,
        LocalDate installDate,

        // SSH credentials cho Health Check Agent (V12) — password ẩn, chỉ trả flag
        Integer sshPort,
        String sshUsername,
        String sshAuthMethod,
        String sshKeyPath,
        boolean hasSshPassword,
        boolean healthCheckConfigured,

        Instant createdAt,
        Instant updatedAt,
        Long version
) {
    public static CiServerResponse from(CiServer s) {
        boolean hasPwd = s.getSshPasswordEncrypted() != null && !s.getSshPasswordEncrypted().isBlank();
        boolean configured =
                s.getSshUsername() != null
                && s.getSshAuthMethod() != null
                && (("SSH_KEY".equals(s.getSshAuthMethod()) && s.getSshKeyPath() != null)
                        || ("PASSWORD".equals(s.getSshAuthMethod()) && hasPwd));
        return new CiServerResponse(
                s.getId(), s.getCode(), s.getName(), s.getDescription(),
                s.getStatus(), s.getEnvironment(), s.getBusinessCriticality(),
                s.getTechnicalOwnerId(), s.getBusinessOwnerId(),
                s.getVendor(), s.getVendorContact(),
                s.getGoLiveDate(), s.getWarrantyExpiryDate(), s.getCostMonthly(),
                s.getExtraAttributes(),
                s.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                s.getHostname(), s.getFqdn(), s.getIpPrivate(), s.getIpPublic(),
                s.getMacAddress(), s.getServerType(), s.getManufacturer(), s.getModel(),
                s.getSerialNumber(), s.getCpuCores(), s.getCpuModel(),
                s.getRamGb(), s.getDiskTotalGb(), s.getDiskType(),
                s.getOsName(), s.getOsVersion(), s.getKernelVersion(),
                s.getArchitecture(), s.getHypervisor(), s.getClusterName(),
                s.getDatacenter(), s.getRack(), s.getRackUnit(),
                s.getPatchLevel(), s.getInstallDate(),
                s.getSshPort(), s.getSshUsername(), s.getSshAuthMethod(),
                s.getSshKeyPath(), hasPwd, configured,
                s.getCreatedAt(), s.getUpdatedAt(), s.getVersion()
        );
    }
}
