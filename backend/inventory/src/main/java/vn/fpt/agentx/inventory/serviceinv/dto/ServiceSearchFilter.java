package vn.fpt.agentx.inventory.serviceinv.dto;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;

import java.util.List;

public record ServiceSearchFilter(
        String q,
        List<ServiceInstance.ServiceType> types,
        List<ServiceInstance.State> states,
        List<ServiceInstance.Criticality> criticalities,
        List<ServiceInstance.HealthStatus> healthStatuses,
        String customer,
        Long ciId,                  // chỉ services link với CI này
        Long specificationId
) {}
