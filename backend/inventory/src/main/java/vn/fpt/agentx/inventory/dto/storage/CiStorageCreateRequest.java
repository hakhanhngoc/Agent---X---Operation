package vn.fpt.agentx.inventory.dto.storage;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

public record CiStorageCreateRequest(
        @NotBlank @Size(max = 64) @Pattern(regexp = "^[A-Z0-9._-]+$") String code,
        @NotBlank @Size(max = 255) String name,
        @Size(max = 4000) String description,
        CiStatus status,
        Environment environment,
        BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        @Size(max = 128) String vendor, @Size(max = 255) String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        @NotBlank @Pattern(regexp = "SAN|NAS|OBJECT|DAS|BLOCK|FILE") String storageType,
        @Size(max = 128) String model,
        @Size(max = 128) String serialNumber,
        @PositiveOrZero BigDecimal capacityTb,
        @PositiveOrZero BigDecimal usedTb,
        @Size(max = 32) String protocol,
        @Size(max = 16) String raidLevel,
        Integer iopsMax,
        Integer throughputMbps,
        @Size(max = 512) String mgmtUrl,
        @Size(max = 255) String location,
        LocalDate installDate
) {}
