package vn.fpt.agentx.auth.dto;

import vn.fpt.agentx.auth.entity.Role;

import java.util.Set;
import java.util.stream.Collectors;

public record RoleResponse(
        String code,
        String nameVi,
        String nameEn,
        String description,
        boolean systemRole,
        Set<String> permissions
) {
    public static RoleResponse from(Role r) {
        return new RoleResponse(
                r.getCode(),
                r.getNameVi(),
                r.getNameEn(),
                r.getDescription(),
                r.isSystemRole(),
                r.getPermissions().stream().map(p -> p.getCode()).collect(Collectors.toSet())
        );
    }
}
