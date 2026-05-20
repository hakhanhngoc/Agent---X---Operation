package vn.fpt.agentx.inventory.contract.dto;

import vn.fpt.agentx.inventory.contract.entity.Contract;

import java.util.List;

public record ContractSearchFilter(
        String q,
        String vendor,
        List<Contract.Type> types,
        List<Contract.Status> statuses,
        Long ownerId,
        Long ciId,                 // chỉ lấy contract đang link với CI này
        Integer expiringWithinDays
) {}
