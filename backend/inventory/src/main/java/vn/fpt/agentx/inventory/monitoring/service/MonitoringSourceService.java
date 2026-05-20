package vn.fpt.agentx.inventory.monitoring.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.monitoring.dto.MonitoringSourceRequest;
import vn.fpt.agentx.inventory.monitoring.dto.MonitoringSourceResponse;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;
import vn.fpt.agentx.inventory.monitoring.repository.MonitoringSourceRepository;
import vn.fpt.agentx.inventory.monitoring.source.MonitoringSource;
import vn.fpt.agentx.inventory.monitoring.source.MonitoringSourceRegistry;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;

@Service
@RequiredArgsConstructor
public class MonitoringSourceService {

    private final MonitoringSourceRepository repo;
    private final MonitoringSourceRegistry registry;

    @Transactional(readOnly = true)
    public List<MonitoringSourceResponse> list() {
        return repo.findByDeletedAtIsNullOrderByCreatedAtDesc()
                .stream().map(MonitoringSourceResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public MonitoringSourceResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(MonitoringSourceResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("monitoring_source", id));
    }

    @Transactional
    public MonitoringSourceResponse create(MonitoringSourceRequest req) {
        if (repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("monitoring.error.code_duplicate");
        }
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        MonitoringSourceEntity s = new MonitoringSourceEntity();
        applyFields(s, req);
        s.setCreatedAt(Instant.now());
        s.setCreatedBy(actor);
        s.setUpdatedAt(Instant.now());
        s.setUpdatedBy(actor);
        return MonitoringSourceResponse.from(repo.save(s));
    }

    @Transactional
    public MonitoringSourceResponse update(Long id, MonitoringSourceRequest req) {
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        MonitoringSourceEntity s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("monitoring_source", id));
        applyFields(s, req);
        s.setUpdatedAt(Instant.now());
        s.setUpdatedBy(actor);
        return MonitoringSourceResponse.from(repo.save(s));
    }

    @Transactional
    public void softDelete(Long id) {
        MonitoringSourceEntity s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("monitoring_source", id));
        s.setDeletedAt(Instant.now());
        repo.save(s);
    }

    /**
     * Test kết nối + auth tới source. Throw {@link BusinessException} nếu fail.
     */
    @Transactional(readOnly = true)
    public void testConnection(Long id) {
        MonitoringSourceEntity s = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("monitoring_source", id));
        MonitoringSource impl = registry.forType(s.getType());
        try {
            impl.ping(s);
        } catch (Exception ex) {
            throw new BusinessException("monitoring.error.test_failed", ex.getMessage());
        }
    }

    private void applyFields(MonitoringSourceEntity s, MonitoringSourceRequest r) {
        s.setCode(r.code());
        s.setName(r.name());
        s.setType(r.type());
        s.setBaseUrl(r.baseUrl());
        if (r.authToken() != null) s.setAuthToken(r.authToken().isBlank() ? null : r.authToken());
        s.setUsername(r.username());
        if (r.password() != null) s.setPasswordEnc(r.password().isBlank() ? null : r.password());
        if (r.timeoutMs() != null) s.setTimeoutMs(r.timeoutMs());
        if (r.enabled() != null) s.setEnabled(r.enabled());
        if (r.pollIntervalSeconds() != null) s.setPollIntervalSeconds(r.pollIntervalSeconds());
        s.setExtraConfig(r.extraConfig() == null ? new HashMap<>() : new HashMap<>(r.extraConfig()));
    }
}
