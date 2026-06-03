package vn.fpt.agentx.inventory.serviceinv.dto;

import jakarta.validation.constraints.*;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record ServiceRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 255) String name,
        String description,
        @NotNull ServiceInstance.ServiceType serviceType,
        Long specificationId,
        @Size(max = 255) String customerName,
        @Size(max = 128) String customerRef,
        ServiceInstance.Criticality businessCriticality,
        @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal slaTargetPct,
        LocalDate startDate,
        LocalDate endDate,
        Long technicalOwnerId,
        Long businessOwnerId,
        Map<String, Object> characteristics,
        List<String> tags,
        String notes
) {}
