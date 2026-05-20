package vn.fpt.agentx.inventory.itsm.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.itsm.adapter.ItsmAdapter;
import vn.fpt.agentx.inventory.itsm.adapter.ItsmAdapterRegistry;
import vn.fpt.agentx.inventory.itsm.dto.ItsmConfigRequest;
import vn.fpt.agentx.inventory.itsm.dto.ItsmConfigResponse;
import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;
import vn.fpt.agentx.inventory.itsm.repository.ItsmConfigRepository;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ItsmConfigService {

    private final ItsmConfigRepository repo;
    private final ItsmAdapterRegistry registry;

    @Transactional(readOnly = true)
    public List<ItsmConfigResponse> list() {
        return repo.findByDeletedAtIsNullOrderByCreatedAtDesc()
                .stream().map(ItsmConfigResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public ItsmConfigResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(ItsmConfigResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("itsm_config", id));
    }

    @Transactional
    public ItsmConfigResponse create(ItsmConfigRequest req) {
        if (repo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("itsm.error.code_duplicate");
        }
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        ItsmConfig c = new ItsmConfig();
        applyFields(c, req);
        c.setCreatedAt(Instant.now());
        c.setCreatedBy(actor);
        c.setUpdatedAt(Instant.now());
        c.setUpdatedBy(actor);
        return ItsmConfigResponse.from(repo.save(c));
    }

    @Transactional
    public ItsmConfigResponse update(Long id, ItsmConfigRequest req) {
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        ItsmConfig c = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("itsm_config", id));
        applyFields(c, req);
        c.setUpdatedAt(Instant.now());
        c.setUpdatedBy(actor);
        return ItsmConfigResponse.from(repo.save(c));
    }

    @Transactional
    public void softDelete(Long id) {
        ItsmConfig c = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("itsm_config", id));
        c.setDeletedAt(Instant.now());
        repo.save(c);
    }

    @Transactional
    public void test(Long id) {
        ItsmConfig c = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("itsm_config", id));
        ItsmAdapter adapter = registry.forSystem(c.getSystem());
        try {
            adapter.ping(c);
            c.setLastTestAt(Instant.now());
            c.setLastTestStatus(ItsmConfig.TestStatus.OK);
            c.setLastTestError(null);
            repo.save(c);
        } catch (Exception ex) {
            c.setLastTestAt(Instant.now());
            c.setLastTestStatus(ItsmConfig.TestStatus.FAILED);
            c.setLastTestError(ex.getMessage());
            repo.save(c);
            throw new BusinessException("itsm.error.test_failed", ex.getMessage());
        }
    }

    private void applyFields(ItsmConfig c, ItsmConfigRequest r) {
        c.setCode(r.code());
        c.setName(r.name());
        c.setSystem(r.system());
        c.setBaseUrl(r.baseUrl());
        if (r.authToken() != null) c.setAuthToken(r.authToken().isBlank() ? null : r.authToken());
        c.setUsername(r.username());
        if (r.password() != null) c.setPasswordEnc(r.password().isBlank() ? null : r.password());
        c.setProjectKey(r.projectKey());
        c.setDefaultIssueType(r.defaultIssueType());
        if (r.webhookSecret() != null) c.setWebhookSecret(r.webhookSecret().isBlank() ? null : r.webhookSecret());
        c.setFieldMapping(r.fieldMapping() == null ? new HashMap<>() : new HashMap<>(r.fieldMapping()));
        if (r.enabled() != null) c.setEnabled(r.enabled());
    }
}
