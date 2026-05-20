package vn.fpt.agentx.inventory.dto.networkdevice;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiNetworkDevice;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

public record CiNetworkDeviceResponse(
        Long id, String code, String name, String description,
        CiStatus status, Environment environment, BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        String vendor, String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        String deviceType, String model, String serialNumber,
        String mgmtIp, Integer mgmtVlan, Integer portCount,
        String firmwareVersion, String licenseTier,
        String location, String rack, Integer rackUnit, Integer powerWatts,
        LocalDate installDate,

        Instant createdAt, Instant updatedAt, Long version
) {
    public static CiNetworkDeviceResponse from(CiNetworkDevice n) {
        return new CiNetworkDeviceResponse(
                n.getId(), n.getCode(), n.getName(), n.getDescription(),
                n.getStatus(), n.getEnvironment(), n.getBusinessCriticality(),
                n.getTechnicalOwnerId(), n.getBusinessOwnerId(),
                n.getVendor(), n.getVendorContact(),
                n.getGoLiveDate(), n.getWarrantyExpiryDate(), n.getCostMonthly(),
                n.getExtraAttributes(),
                n.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                n.getDeviceType(), n.getModel(), n.getSerialNumber(),
                n.getMgmtIp(), n.getMgmtVlan(), n.getPortCount(),
                n.getFirmwareVersion(), n.getLicenseTier(),
                n.getLocation(), n.getRack(), n.getRackUnit(), n.getPowerWatts(),
                n.getInstallDate(),
                n.getCreatedAt(), n.getUpdatedAt(), n.getVersion()
        );
    }
}
