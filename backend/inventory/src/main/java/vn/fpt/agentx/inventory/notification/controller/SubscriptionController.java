package vn.fpt.agentx.inventory.notification.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.inventory.notification.dto.SubscriptionRequest;
import vn.fpt.agentx.inventory.notification.dto.SubscriptionResponse;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.notification.service.SubscriptionService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class SubscriptionController {

    private final SubscriptionService service;

    @GetMapping("/subscriptions")
    @PreAuthorize("isAuthenticated()")
    public List<SubscriptionResponse> myList() {
        return service.listForUser(SecurityUtils.currentUserId());
    }

    @PutMapping("/subscriptions")
    @PreAuthorize("isAuthenticated()")
    public SubscriptionResponse upsert(@Valid @RequestBody SubscriptionRequest req) {
        return service.upsert(SecurityUtils.currentUserId(), req);
    }

    @GetMapping("/event-types")
    @PreAuthorize("isAuthenticated()")
    public String[] eventTypes() {
        return DomainEventTypes.ALL;
    }
}
