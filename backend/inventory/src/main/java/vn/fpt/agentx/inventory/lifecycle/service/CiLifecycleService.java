package vn.fpt.agentx.inventory.lifecycle.service;

import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.lifecycle.LifecycleStateMachine;
import vn.fpt.agentx.inventory.lifecycle.dto.LifecycleEventResponse;
import vn.fpt.agentx.inventory.lifecycle.dto.LifecycleTransitionRequest;
import vn.fpt.agentx.inventory.lifecycle.entity.CiLifecycleEvent;
import vn.fpt.agentx.inventory.lifecycle.repository.CiLifecycleEventRepository;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.repository.CiRepository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CiLifecycleService {

    private final CiRepository ciRepository;
    private final CiLifecycleEventRepository eventRepository;
    private final ApplicationEventPublisher events;

    @Transactional(readOnly = true)
    public List<LifecycleEventResponse> history(Long ciId) {
        ciRepository.findByIdAndDeletedAtIsNull(ciId)
                .orElseThrow(() -> ResourceNotFoundException.byId("ci", ciId));
        return eventRepository.findByCiIdOrderByOccurredAtDesc(ciId)
                .stream().map(LifecycleEventResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public Set<CiStatus> nextStates(Long ciId) {
        Ci ci = ciRepository.findByIdAndDeletedAtIsNull(ciId)
                .orElseThrow(() -> ResourceNotFoundException.byId("ci", ciId));
        return LifecycleStateMachine.nextStates(ci.getStatus());
    }

    @Transactional
    public LifecycleEventResponse transition(Long ciId, LifecycleTransitionRequest req) {
        Ci ci = ciRepository.findByIdAndDeletedAtIsNull(ciId)
                .orElseThrow(() -> ResourceNotFoundException.byId("ci", ciId));

        CiStatus from = ci.getStatus();
        CiStatus to = req.toStatus();

        if (from == to) {
            throw new BusinessException("lifecycle.error.same_status");
        }

        boolean force = Boolean.TRUE.equals(req.force());
        boolean isAdmin = SecurityUtils.hasRole("ADMIN");

        if (!LifecycleStateMachine.isAllowed(from, to)) {
            if (!force) {
                throw new BusinessException("lifecycle.error.transition_not_allowed",
                        from.name(), to.name());
            }
            if (!isAdmin) {
                // Chỉ ADMIN mới được force qua state machine
                throw new BusinessException("lifecycle.error.force_requires_admin");
            }
        }

        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);

        ci.setStatus(to);
        ciRepository.save(ci);

        CiLifecycleEvent evt = new CiLifecycleEvent();
        evt.setCiId(ci.getId());
        evt.setFromStatus(from);
        evt.setToStatus(to);
        evt.setReason(req.reason());
        evt.setOccurredBy(actor);
        Map<String, Object> meta = new HashMap<>();
        meta.put("forced", !LifecycleStateMachine.isAllowed(from, to));
        evt.setMetadata(meta);
        evt = eventRepository.save(evt);

        // Emit domain event — sẽ được outbox listener bắt sau commit
        Map<String, Object> payload = new HashMap<>();
        payload.put("ciId", ci.getId());
        payload.put("ciCode", ci.getCode());
        payload.put("ciName", ci.getName());
        payload.put("fromStatus", from.name());
        payload.put("toStatus", to.name());
        payload.put("reason", req.reason());
        payload.put("technicalOwnerId", ci.getTechnicalOwnerId());
        payload.put("businessOwnerId", ci.getBusinessOwnerId());

        DomainEvent.Severity severity = (to == CiStatus.RETIRED || to == CiStatus.DISPOSED)
                ? DomainEvent.Severity.WARNING
                : DomainEvent.Severity.INFO;

        events.publishEvent(DomainEvent.of(
                DomainEventTypes.CI_STATUS_CHANGED, "ci", ci.getId(),
                severity, payload, actor));

        return LifecycleEventResponse.from(evt);
    }
}
