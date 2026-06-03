package vn.fpt.agentx.inventory.serviceinv.dto;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;

import java.util.List;

/**
 * Tree node cho FE indented list. Đệ quy chứa children.
 */
public record ServiceTreeNode(
        Long id,
        String code,
        String name,
        ServiceInstance.ServiceType serviceType,
        ServiceInstance.State state,
        ServiceInstance.HealthStatus healthStatus,
        Integer depth,
        List<ServiceTreeNode> children
) {}
