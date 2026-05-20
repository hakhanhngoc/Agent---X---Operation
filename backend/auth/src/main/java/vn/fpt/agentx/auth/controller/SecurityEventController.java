package vn.fpt.agentx.auth.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.fpt.agentx.auth.entity.SecurityEvent;
import vn.fpt.agentx.auth.service.SecurityEventService;
import vn.fpt.agentx.common.dto.PageResponse;

@RestController
@RequestMapping("/api/v1/security-events")
@RequiredArgsConstructor
public class SecurityEventController {

    private final SecurityEventService service;

    @GetMapping
    @PreAuthorize("hasAuthority('security_event.read') or hasRole('ADMIN')")
    public PageResponse<SecurityEvent> list(Pageable pageable) {
        return PageResponse.from(service.list(pageable));
    }
}
