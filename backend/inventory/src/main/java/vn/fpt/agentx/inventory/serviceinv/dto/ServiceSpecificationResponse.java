package vn.fpt.agentx.inventory.serviceinv.dto;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceSpecification;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record ServiceSpecificationResponse(
        Long id,
        String code,
        String name,
        String description,
        ServiceSpecification.SpecType specType,
        String category,
        String versionLabel,
        Boolean isBundle,
        Map<String, Object> characteristicsSchema,
        BigDecimal defaultSlaTargetPct,
        Boolean isActive,
        List<String> tags,
        Instant createdAt,
        Instant updatedAt,
        Long version
) {
    public static ServiceSpecificationResponse from(ServiceSpecification s) {
        return new ServiceSpecificationResponse(
                s.getId(), s.getCode(), s.getName(), s.getDescription(), s.getSpecType(),
                s.getCategory(), s.getVersionLabel(), s.getIsBundle(),
                s.getCharacteristicsSchema(), s.getDefaultSlaTargetPct(),
                s.getIsActive(), s.getTags(),
                s.getCreatedAt(), s.getUpdatedAt(), s.getVersion()
        );
    }
}
