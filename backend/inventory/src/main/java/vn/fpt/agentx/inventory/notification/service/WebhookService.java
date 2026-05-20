package vn.fpt.agentx.inventory.notification.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.notification.dto.WebhookRequest;
import vn.fpt.agentx.inventory.notification.dto.WebhookResponse;
import vn.fpt.agentx.inventory.notification.entity.WebhookEndpoint;
import vn.fpt.agentx.inventory.notification.repository.WebhookEndpointRepository;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class WebhookService {

    private final WebhookEndpointRepository repo;

    @Transactional(readOnly = true)
    public List<WebhookResponse> list() {
        return repo.findByDeletedAtIsNullOrderByCreatedAtDesc()
                .stream().map(WebhookResponse::from).toList();
    }

    @Transactional
    public WebhookResponse create(WebhookRequest req) {
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        WebhookEndpoint w = new WebhookEndpoint();
        applyFields(w, req);
        w.setCreatedAt(Instant.now());
        w.setCreatedBy(actor);
        w.setUpdatedAt(Instant.now());
        w.setUpdatedBy(actor);
        if (w.getEnabled() == null) w.setEnabled(true);
        return WebhookResponse.from(repo.save(w));
    }

    @Transactional
    public WebhookResponse update(Long id, WebhookRequest req) {
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        WebhookEndpoint w = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("webhook", id));
        applyFields(w, req);
        w.setUpdatedAt(Instant.now());
        w.setUpdatedBy(actor);
        return WebhookResponse.from(repo.save(w));
    }

    @Transactional
    public void delete(Long id) {
        WebhookEndpoint w = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("webhook", id));
        w.setDeletedAt(Instant.now());
        repo.save(w);
    }

    private void applyFields(WebhookEndpoint w, WebhookRequest req) {
        if (req.name() != null) w.setName(req.name());
        if (req.url() != null) w.setUrl(req.url());
        if (req.secret() != null) w.setSecret(req.secret().isBlank() ? null : req.secret());
        if (req.eventTypes() != null) w.setEventTypes(req.eventTypes());
        if (req.enabled() != null) w.setEnabled(req.enabled());
    }
}
