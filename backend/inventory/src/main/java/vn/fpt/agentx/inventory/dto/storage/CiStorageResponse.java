package vn.fpt.agentx.inventory.dto.storage;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.CiStorage;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

public record CiStorageResponse(
        Long id, String code, String name, String description,
        CiStatus status, Environment environment, BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        String vendor, String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        String storageType, String model, String serialNumber,
        BigDecimal capacityTb, BigDecimal usedTb,
        String protocol, String raidLevel,
        Integer iopsMax, Integer throughputMbps,
        String mgmtUrl, String location,
        LocalDate installDate,

        Instant createdAt, Instant updatedAt, Long version
) {
    public static CiStorageResponse from(CiStorage s) {
        return new CiStorageResponse(
                s.getId(), s.getCode(), s.getName(), s.getDescription(),
                s.getStatus(), s.getEnvironment(), s.getBusinessCriticality(),
                s.getTechnicalOwnerId(), s.getBusinessOwnerId(),
                s.getVendor(), s.getVendorContact(),
                s.getGoLiveDate(), s.getWarrantyExpiryDate(), s.getCostMonthly(),
                s.getExtraAttributes(),
                s.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                s.getStorageType(), s.getModel(), s.getSerialNumber(),
                s.getCapacityTb(), s.getUsedTb(),
                s.getProtocol(), s.getRaidLevel(),
                s.getIopsMax(), s.getThroughputMbps(),
                s.getMgmtUrl(), s.getLocation(),
                s.getInstallDate(),
                s.getCreatedAt(), s.getUpdatedAt(), s.getVersion()
        );
    }
}
