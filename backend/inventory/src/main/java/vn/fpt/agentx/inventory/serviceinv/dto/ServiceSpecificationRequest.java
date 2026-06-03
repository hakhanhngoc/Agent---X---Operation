package vn.fpt.agentx.inventory.serviceinv.dto;

import jakarta.validation.constraints.*;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceSpecification;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public record ServiceSpecificationRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 255) String name,
        String description,
        @NotNull ServiceSpecification.SpecType specType,
        @Size(max = 64) String category,
        @Size(max = 32) String versionLabel,
        Boolean isBundle,
        Map<String, Object> characteristicsSchema,
        @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal defaultSlaTargetPct,
        Boolean isActive,
        List<String> tags
) {}
