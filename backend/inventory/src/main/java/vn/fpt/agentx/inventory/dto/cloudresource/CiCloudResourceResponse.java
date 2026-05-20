package vn.fpt.agentx.inventory.dto.cloudresource;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiCloudResource;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

public record CiCloudResourceResponse(
        Long id, String code, String name, String description,
        CiStatus status, Environment environment, BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        String vendor, String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        String provider, String resourceKind, String region,
        String accountId, String resourceId,
        String instanceType, String state,
        String costCurrency, Map<String, Object> tagsJson,
        Instant lastSyncedAt,

        Instant createdAt, Instant updatedAt, Long version
) {
    public static CiCloudResourceResponse from(CiCloudResource c) {
        return new CiCloudResourceResponse(
                c.getId(), c.getCode(), c.getName(), c.getDescription(),
                c.getStatus(), c.getEnvironment(), c.getBusinessCriticality(),
                c.getTechnicalOwnerId(), c.getBusinessOwnerId(),
                c.getVendor(), c.getVendorContact(),
                c.getGoLiveDate(), c.getWarrantyExpiryDate(), c.getCostMonthly(),
                c.getExtraAttributes(),
                c.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                c.getProvider(), c.getResourceKind(), c.getRegion(),
                c.getAccountId(), c.getResourceId(),
                c.getInstanceType(), c.getState(),
                c.getCostCurrency(), c.getTagsJson(),
                c.getLastSyncedAt(),
                c.getCreatedAt(), c.getUpdatedAt(), c.getVersion()
        );
    }
}
