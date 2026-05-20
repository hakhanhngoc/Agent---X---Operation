package vn.fpt.agentx.inventory.notification.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.notification.dto.WebhookRequest;
import vn.fpt.agentx.inventory.notification.dto.WebhookResponse;
import vn.fpt.agentx.inventory.notification.service.WebhookService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/notifications/webhooks")
@RequiredArgsConstructor
public class WebhookController {

    private final WebhookService service;

    @GetMapping
    @PreAuthorize("hasAuthority('notification.admin') or hasRole('ADMIN')")
    public List<WebhookResponse> list() { return service.list(); }

    @PostMapping
    @PreAuthorize("hasAuthority('notification.admin') or hasRole('ADMIN')")
    public ResponseEntity<WebhookResponse> create(@Valid @RequestBody WebhookRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('notification.admin') or hasRole('ADMIN')")
    public WebhookResponse update(@PathVariable Long id, @Valid @RequestBody WebhookRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('notification.admin') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
