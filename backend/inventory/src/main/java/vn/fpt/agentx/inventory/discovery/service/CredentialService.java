package vn.fpt.agentx.inventory.discovery.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.discovery.entity.DiscoveryCredential;
import vn.fpt.agentx.inventory.discovery.repository.DiscoveryCredentialRepository;

import java.time.Instant;
import java.util.List;

/**
 * Quản lý credential cho discovery. Pilot encrypted_value plaintext placeholder —
 * phase 9 sẽ migrate sang HashiCorp Vault.
 */
@Service
@RequiredArgsConstructor
public class CredentialService {

    private final DiscoveryCredentialRepository repo;

    @Transactional(readOnly = true)
    public List<DiscoveryCredential> list() {
        return repo.findByDeletedAtIsNullOrderByCreatedAtDesc();
    }

    @Transactional(readOnly = true)
    public DiscoveryCredential get(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("credential", id));
    }

    @Transactional
    public DiscoveryCredential create(DiscoveryCredential req) {
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        req.setId(null);
        req.setCreatedAt(Instant.now());
        req.setCreatedBy(actor);
        req.setUpdatedAt(Instant.now());
        req.setUpdatedBy(actor);
        if (req.getEnabled() == null) req.setEnabled(true);
        return repo.save(req);
    }

    @Transactional
    public DiscoveryCredential update(Long id, DiscoveryCredential req) {
        DiscoveryCredential existing = get(id);
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        existing.setName(req.getName());
        existing.setCredentialType(req.getCredentialType());
        if (req.getEncryptedValue() != null) existing.setEncryptedValue(req.getEncryptedValue());
        existing.setUsername(req.getUsername());
        existing.setScopeCidr(req.getScopeCidr());
        existing.setScopeTag(req.getScopeTag());
        if (req.getEnabled() != null) existing.setEnabled(req.getEnabled());
        existing.setUpdatedAt(Instant.now());
        existing.setUpdatedBy(actor);
        return repo.save(existing);
    }

    @Transactional
    public void delete(Long id) {
        DiscoveryCredential c = get(id);
        c.setDeletedAt(Instant.now());
        repo.save(c);
    }
}
