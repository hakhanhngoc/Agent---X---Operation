package vn.fpt.agentx.inventory.dto.server;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

public record CiServerCreateRequest(
        @NotBlank @Size(max = 64) @Pattern(regexp = "^[A-Z0-9._-]+$") String code,
        @NotBlank @Size(max = 255) String name,
        @Size(max = 4000) String description,
        CiStatus status,
        Environment environment,
        BusinessCriticality businessCriticality,
        Long technicalOwnerId,
        Long businessOwnerId,
        @Size(max = 128) String vendor,
        @Size(max = 255) String vendorContact,
        LocalDate goLiveDate,
        LocalDate warrantyExpiryDate,
        BigDecimal costMonthly,
        Map<String, Object> extraAttributes,
        Set<String> tags,

        // Server-specific
        @NotBlank @Size(max = 255) String hostname,
        @Size(max = 255) String fqdn,
        String ipPrivate,
        String ipPublic,
        @Size(max = 17) String macAddress,
        @Pattern(regexp = "PHYSICAL|VM|CONTAINER_HOST") String serverType,
        String manufacturer,
        String model,
        String serialNumber,
        @Positive Integer cpuCores,
        String cpuModel,
        @Positive Integer ramGb,
        @Positive Integer diskTotalGb,
        @Pattern(regexp = "SSD|HDD|NVMe|MIXED") String diskType,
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

        // SSH credentials for Health Check Agent (V12) — tất cả optional
        @Min(1) @Max(65535) Integer sshPort,
        @Size(max = 64) String sshUsername,
        @Pattern(regexp = "SSH_KEY|PASSWORD") String sshAuthMethod,
        @Size(max = 255) String sshKeyPath,
        String sshPassword  // plain — service sẽ encrypt trước khi lưu
) {}
