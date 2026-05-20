package vn.fpt.agentx.inventory.dto.networkdevice;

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

public record CiNetworkDeviceCreateRequest(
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

        @NotBlank @Pattern(regexp = "SWITCH|ROUTER|FIREWALL|LOAD_BALANCER|AP|MODEM|GATEWAY|VPN|IDS_IPS")
        String deviceType,
        @Size(max = 128) String model,
        @Size(max = 128) String serialNumber,
        @Size(max = 45) String mgmtIp,
        Integer mgmtVlan,
        @Positive Integer portCount,
        @Size(max = 64) String firmwareVersion,
        @Size(max = 64) String licenseTier,
        @Size(max = 255) String location,
        @Size(max = 64) String rack,
        Integer rackUnit,
        Integer powerWatts,
        LocalDate installDate
) {}
