package vn.fpt.agentx.auth.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.fpt.agentx.auth.dto.RoleResponse;
import vn.fpt.agentx.auth.repository.RoleRepository;

import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/v1/roles")
@RequiredArgsConstructor
public class RoleController {

    private final RoleRepository roleRepo;

    @GetMapping
    @PreAuthorize("hasAuthority('user.read') or hasAuthority('user.manage') or hasRole('ADMIN')")
    public List<RoleResponse> list() {
        return roleRepo.findAll().stream()
                .sorted(Comparator.comparing(r -> r.getCode()))
                .map(RoleResponse::from)
                .toList();
    }
}
