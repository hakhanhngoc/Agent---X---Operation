package vn.fpt.agentx.inventory.serviceinv.dto;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record ServiceResponse(
        Long id,
        String code,
        String name,
        String description,
        ServiceInstance.ServiceType serviceType,
        ServiceInstance.State state,
        Long specificationId,
        String specificationCode,
        String customerName,
        String customerRef,
        ServiceInstance.Criticality businessCriticality,
        BigDecimal slaTargetPct,
        BigDecimal slaCurrentPct,
        ServiceInstance.HealthStatus healthStatus,
        LocalDate startDate,
        LocalDate endDate,
        Long technicalOwnerId,
        Long businessOwnerId,
        Map<String, Object> characteristics,
        List<String> tags,
        String notes,
        Instant createdAt,
        Instant updatedAt,
        Long version
) {
    public static ServiceResponse from(ServiceInstance s, String specCode) {
        return new ServiceResponse(
                s.getId(), s.getCode(), s.getName(), s.getDescription(),
                s.getServiceType(), s.getState(), s.getSpecificationId(), specCode,
                s.getCustomerName(), s.getCustomerRef(), s.getBusinessCriticality(),
                s.getSlaTargetPct(), s.getSlaCurrentPct(), s.getHealthStatus(),
                s.getStartDate(), s.getEndDate(),
                s.getTechnicalOwnerId(), s.getBusinessOwnerId(),
                s.getCharacteristics(), s.getTags(), s.getNotes(),
                s.getCreatedAt(), s.getUpdatedAt(), s.getVersion()
        );
    }
}
