package vn.fpt.agentx.inventory.rca.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.rca.dto.*;
import vn.fpt.agentx.inventory.rca.entity.Incident;
import vn.fpt.agentx.inventory.rca.entity.IncidentEvent;
import vn.fpt.agentx.inventory.rca.entity.IncidentSuspect;
import vn.fpt.agentx.inventory.rca.repository.IncidentEventRepository;
import vn.fpt.agentx.inventory.rca.repository.IncidentRepository;
import vn.fpt.agentx.inventory.rca.repository.IncidentSuspectRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class IncidentService {

    private final IncidentRepository incidentRepo;
    private final IncidentSuspectRepository suspectRepo;
    private final IncidentEventRepository eventRepo;
    private final CiRepository ciRepo;
    private final RuleEngineService ruleEngine;
    private final ApplicationEventPublisher events;

    @Transactional(readOnly = true)
    public Page<IncidentResponse> search(IncidentSearchFilter f, Pageable pageable) {
        Specification<Incident> spec = (root, query, cb) -> cb.conjunction();
        if (f != null) {
            if (f.q() != null && !f.q().isBlank()) {
                String like = "%" + f.q().toLowerCase() + "%";
                spec = spec.and((r, q, cb) -> cb.or(
                        cb.like(cb.lower(r.get("code")), like),
                        cb.like(cb.lower(r.get("title")), like)));
            }
            if (f.statuses() != null && !f.statuses().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("status").in(f.statuses()));
            }
            if (f.severities() != null && !f.severities().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("severity").in(f.severities()));
            }
            if (f.sources() != null && !f.sources().isEmpty()) {
                spec = spec.and((r, q, cb) -> r.get("source").in(f.sources()));
            }
            if (f.ciId() != null) {
                spec = spec.and((r, q, cb) -> cb.equal(r.get("ciId"), f.ciId()));
            }
        }
        return incidentRepo.findAll(spec, pageable).map(IncidentResponse::from);
    }

    @Transactional(readOnly = true)
    public IncidentDetailResponse getDetail(Long id) {
        Incident i = incidentRepo.findById(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("incident", id));
        List<IncidentSuspect> rawSuspects = suspectRepo.findByIncidentIdOrderByScoreDesc(id);
        List<IncidentSuspectResponse> suspects = rawSuspects.stream().map(s -> {
            Ci ci = ciRepo.findById(s.getCiId()).orElse(null);
            return IncidentSuspectResponse.from(s,
                    ci == null ? null : ci.getCode(),
                    ci == null ? null : ci.getName(),
                    ci == null ? null : ci.getResourceType());
        }).toList();
        List<IncidentEventResponse> timeline = eventRepo.findByIncidentIdOrderByOccurredAtAsc(id)
                .stream().map(IncidentEventResponse::from).toList();
        return new IncidentDetailResponse(IncidentResponse.from(i), suspects, timeline);
    }

    @Transactional
    public IncidentResponse open(IncidentRequest req) {
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        Incident i = new Incident();
        i.setCode(nextCode());
        i.setTitle(req.title());
        i.setDescription(req.description());
        i.setSeverity(req.severity());
        i.setSource(req.source() == null ? Incident.Source.MANUAL : req.source());
        i.setSourceRef(req.sourceRef());
        i.setCiId(req.ciId());
        i.setOpenedAt(Instant.now());
        i.setOpenedBy(actor);
        i.setStatus(Incident.Status.OPEN);
        i = incidentRepo.save(i);

        logTimeline(i.getId(), IncidentEvent.EventType.OPENED,
                "Incident opened: " + i.getTitle(), Map.of(), actor);

        // Run rule engine — trigger event "*" since manual create
        ruleEngine.evaluate(i, req.source() == Incident.Source.MONITORING ? "CI_HEALTH_DOWN" : "*");

        // Emit domain event for notification
        Map<String, Object> payload = new HashMap<>();
        payload.put("incidentCode", i.getCode());
        payload.put("title", i.getTitle());
        payload.put("severity", i.getSeverity().name());
        payload.put("source", i.getSource().name());
        if (i.getCiId() != null) payload.put("ciId", i.getCiId());
        events.publishEvent(DomainEvent.of(
                DomainEventTypes.INCIDENT_OPENED, "incident", i.getId(),
                severityFor(i.getSeverity()), payload, actor));

        return IncidentResponse.from(i);
    }

    /**
     * Mở incident từ event tự động (vd CI_HEALTH_DOWN). De-dup theo (source, source_ref).
     * Race-safe: nếu thread khác chèn cùng key giữa lúc check + insert thì
     * partial UNIQUE index (V10) sẽ ném DataIntegrityViolationException và ta
     * load lại record vừa được thread kia tạo.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Incident openFromEvent(Incident.Source source, String sourceRef, String title, String description,
                                   Incident.Severity severity, Long ciId, String triggerEventType) {
        return incidentRepo.findBySourceAndSourceRef(source, sourceRef).orElseGet(() -> {
            try {
                return createAutoIncident(source, sourceRef, title, description, severity, ciId, triggerEventType);
            } catch (org.springframework.dao.DataIntegrityViolationException race) {
                // UK uk_incident_source_ref violation — thread khác đã tạo cùng key.
                log.info("openFromEvent race for {}:{} — using existing incident", source, sourceRef);
                return incidentRepo.findBySourceAndSourceRef(source, sourceRef)
                        .orElseThrow(() -> race);
            }
        });
    }

    private Incident createAutoIncident(Incident.Source source, String sourceRef, String title, String description,
                                        Incident.Severity severity, Long ciId, String triggerEventType) {
        Incident i = new Incident();
        i.setCode(nextCode());
        i.setTitle(title);
        i.setDescription(description);
        i.setSeverity(severity);
        i.setSource(source);
        i.setSourceRef(sourceRef);
        i.setCiId(ciId);
        i.setStatus(Incident.Status.OPEN);
        i.setOpenedAt(Instant.now());
        Incident saved = incidentRepo.saveAndFlush(i);

        logTimeline(saved.getId(), IncidentEvent.EventType.OPENED,
                "Auto-opened from " + source + ":" + sourceRef, Map.of(), null);

        ruleEngine.evaluate(saved, triggerEventType);

        Map<String, Object> payload = new HashMap<>();
        payload.put("incidentCode", saved.getCode());
        payload.put("title", saved.getTitle());
        payload.put("severity", saved.getSeverity().name());
        payload.put("source", source.name());
        payload.put("sourceRef", sourceRef);
        if (ciId != null) payload.put("ciId", ciId);
        events.publishEvent(DomainEvent.of(
                DomainEventTypes.INCIDENT_OPENED, "incident", saved.getId(),
                severityFor(severity), payload, null));

        log.info("Incident {} auto-opened from {}:{}", saved.getCode(), source, sourceRef);
        return saved;
    }

    @Transactional
    public IncidentResponse comment(Long id, String message) {
        Incident i = incidentRepo.findById(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("incident", id));
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        logTimeline(i.getId(), IncidentEvent.EventType.COMMENT, message, Map.of(), actor);
        return IncidentResponse.from(i);
    }

    @Transactional
    public IncidentResponse changeStatus(Long id, Incident.Status to, String message) {
        Incident i = incidentRepo.findById(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("incident", id));
        Incident.Status from = i.getStatus();
        if (from == to) throw new BusinessException("incident.error.same_status");
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        i.setStatus(to);
        if (to == Incident.Status.RESOLVED || to == Incident.Status.CLOSED) {
            i.setClosedAt(Instant.now());
            i.setClosedBy(actor);
            i.setResolution(message);
        } else if (from == Incident.Status.RESOLVED || from == Incident.Status.CLOSED) {
            i.setClosedAt(null);
            i.setClosedBy(null);
        }
        incidentRepo.save(i);

        Map<String, Object> meta = new HashMap<>();
        meta.put("from", from.name());
        meta.put("to", to.name());
        IncidentEvent.EventType evtType = switch (to) {
            case RESOLVED -> IncidentEvent.EventType.RESOLVED;
            case CLOSED -> IncidentEvent.EventType.CLOSED;
            default -> from == Incident.Status.RESOLVED || from == Incident.Status.CLOSED
                    ? IncidentEvent.EventType.REOPENED
                    : IncidentEvent.EventType.STATUS_CHANGE;
        };
        logTimeline(i.getId(), evtType, message, meta, actor);

        // Emit notification event
        String eventType = switch (to) {
            case RESOLVED -> DomainEventTypes.INCIDENT_RESOLVED;
            case CLOSED -> DomainEventTypes.INCIDENT_CLOSED;
            default -> DomainEventTypes.INCIDENT_STATUS_CHANGED;
        };
        Map<String, Object> payload = new HashMap<>();
        payload.put("incidentCode", i.getCode());
        payload.put("title", i.getTitle());
        payload.put("from", from.name());
        payload.put("to", to.name());
        if (i.getCiId() != null) payload.put("ciId", i.getCiId());
        events.publishEvent(DomainEvent.of(
                eventType, "incident", i.getId(),
                severityFor(i.getSeverity()), payload, actor));

        return IncidentResponse.from(i);
    }

    @Transactional
    public void reevaluate(Long id) {
        Incident i = incidentRepo.findById(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("incident", id));
        suspectRepo.deleteByIncidentId(id);
        ruleEngine.evaluate(i, i.getSource() == Incident.Source.MONITORING ? "CI_HEALTH_DOWN" : "*");
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        logTimeline(i.getId(), IncidentEvent.EventType.SUSPECT_ADDED,
                "Re-evaluated rules", Map.of(), actor);
    }

    private void logTimeline(Long incidentId, IncidentEvent.EventType type, String message,
                              Map<String, Object> metadata, Long actor) {
        IncidentEvent e = new IncidentEvent();
        e.setIncidentId(incidentId);
        e.setType(type);
        e.setMessage(message);
        e.setMetadata(new HashMap<>(metadata));
        e.setOccurredAt(Instant.now());
        e.setOccurredBy(actor);
        eventRepo.save(e);
    }

    private DomainEvent.Severity severityFor(Incident.Severity s) {
        return switch (s) {
            case ERROR -> DomainEvent.Severity.ERROR;
            case WARNING -> DomainEvent.Severity.WARNING;
            case INFO -> DomainEvent.Severity.INFO;
        };
    }

    private synchronized String nextCode() {
        int year = LocalDate.now().getYear();
        String prefix = "INC-" + year + "-";
        Integer max = incidentRepo.maxSequenceForPrefix(prefix + "%");
        int next = (max == null ? 0 : max) + 1;
        return String.format("INC-%d-%04d", year, next);
    }
}
