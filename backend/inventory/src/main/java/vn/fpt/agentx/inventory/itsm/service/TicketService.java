package vn.fpt.agentx.inventory.itsm.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.itsm.adapter.ItsmAdapter;
import vn.fpt.agentx.inventory.itsm.adapter.ItsmAdapterRegistry;
import vn.fpt.agentx.inventory.itsm.dto.CreateTicketRequest;
import vn.fpt.agentx.inventory.itsm.dto.LinkTicketRequest;
import vn.fpt.agentx.inventory.itsm.dto.TicketResponse;
import vn.fpt.agentx.inventory.itsm.entity.CiTicketLink;
import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;
import vn.fpt.agentx.inventory.itsm.entity.TicketStatusHistory;
import vn.fpt.agentx.inventory.itsm.repository.CiTicketLinkRepository;
import vn.fpt.agentx.inventory.itsm.repository.ItsmConfigRepository;
import vn.fpt.agentx.inventory.itsm.repository.TicketStatusHistoryRepository;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.repository.CiRepository;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class TicketService {

    private final CiTicketLinkRepository linkRepo;
    private final ItsmConfigRepository configRepo;
    private final ItsmAdapterRegistry registry;
    private final CiRepository ciRepo;
    private final TicketStatusHistoryRepository historyRepo;
    private final ApplicationEventPublisher events;

    @Transactional(readOnly = true)
    public List<TicketResponse> listForCi(Long ciId) {
        List<CiTicketLink> links = linkRepo.findByCiIdAndDeletedAtIsNullOrderByOpenedAtDesc(ciId);
        if (links.isEmpty()) return List.of();
        Map<Long, String> configCodes = new HashMap<>();
        configRepo.findAllById(links.stream().map(CiTicketLink::getConfigId).toList())
                .forEach(c -> configCodes.put(c.getId(), c.getCode()));
        return links.stream()
                .map(l -> TicketResponse.from(l, configCodes.getOrDefault(l.getConfigId(), "?")))
                .toList();
    }

    @Transactional
    public TicketResponse createTicket(CreateTicketRequest req) {
        ItsmConfig cfg = configRepo.findByIdAndDeletedAtIsNull(req.configId())
                .orElseThrow(() -> ResourceNotFoundException.byId("itsm_config", req.configId()));
        Ci ci = null;
        if (req.ciId() != null) {
            ci = ciRepo.findByIdAndDeletedAtIsNull(req.ciId())
                    .orElseThrow(() -> ResourceNotFoundException.byId("ci", req.ciId()));
        }

        ItsmAdapter adapter = registry.forSystem(cfg.getSystem());
        ItsmAdapter.CreateTicketRequest adapterReq = new ItsmAdapter.CreateTicketRequest(
                req.summary(), req.description(), req.issueType(), req.priority(), req.assignee(),
                Map.of(),
                ci == null ? null : ci.getId(),
                ci == null ? null : ci.getCode(),
                ci == null ? null : ci.getName()
        );
        ItsmAdapter.TicketSnapshot snap;
        try {
            snap = adapter.createTicket(cfg, adapterReq);
        } catch (Exception ex) {
            log.error("ITSM create ticket failed for cfg={} ci={}: {}",
                    cfg.getCode(), req.ciId(), ex.getMessage(), ex);
            throw new BusinessException("itsm.error.create_failed", ex.getMessage());
        }

        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        CiTicketLink link = upsertFromSnapshot(cfg, req.ciId(), snap, actor);

        emit(DomainEventTypes.TICKET_CREATED, link, ci, DomainEvent.Severity.INFO);
        return TicketResponse.from(link, cfg.getCode());
    }

    @Transactional
    public TicketResponse linkExisting(LinkTicketRequest req) {
        ItsmConfig cfg = configRepo.findByIdAndDeletedAtIsNull(req.configId())
                .orElseThrow(() -> ResourceNotFoundException.byId("itsm_config", req.configId()));
        Ci ci = null;
        if (req.ciId() != null) {
            ci = ciRepo.findByIdAndDeletedAtIsNull(req.ciId())
                    .orElseThrow(() -> ResourceNotFoundException.byId("ci", req.ciId()));
        }
        ItsmAdapter adapter = registry.forSystem(cfg.getSystem());
        ItsmAdapter.TicketSnapshot snap;
        try {
            snap = adapter.fetchTicket(cfg, req.externalId());
        } catch (Exception ex) {
            throw new BusinessException("itsm.error.fetch_failed", ex.getMessage());
        }
        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        CiTicketLink link = upsertFromSnapshot(cfg, req.ciId(), snap, actor);
        emit(DomainEventTypes.TICKET_CREATED, link, ci, DomainEvent.Severity.INFO);
        return TicketResponse.from(link, cfg.getCode());
    }

    @Transactional
    public void unlink(Long linkId) {
        CiTicketLink l = linkRepo.findByIdAndDeletedAtIsNull(linkId)
                .orElseThrow(() -> ResourceNotFoundException.byId("ticket_link", linkId));
        l.setDeletedAt(Instant.now());
        linkRepo.save(l);
    }

    /**
     * Áp snapshot vào ticket link, log history nếu status đổi, emit event.
     */
    @Transactional
    public CiTicketLink applyWebhookEvent(ItsmConfig cfg, ItsmAdapter.TicketEvent event) {
        ItsmAdapter.TicketSnapshot snap = event.updated();
        CiTicketLink existing = linkRepo
                .findByConfigIdAndExternalIdAndDeletedAtIsNull(cfg.getId(), snap.externalId())
                .orElse(null);
        String oldStatus = existing == null ? null : existing.getStatus();
        Long ciId = existing == null ? null : existing.getCiId();

        CiTicketLink link = upsertFromSnapshot(cfg, ciId, snap, null);

        // History entry
        if (existing != null && oldStatus != null && !oldStatus.equals(link.getStatus())) {
            TicketStatusHistory h = new TicketStatusHistory();
            h.setLinkId(link.getId());
            h.setFromStatus(oldStatus);
            h.setToStatus(link.getStatus());
            h.setSource(TicketStatusHistory.Source.WEBHOOK);
            historyRepo.save(h);

            // Emit events
            Ci ci = ciId == null ? null : ciRepo.findByIdAndDeletedAtIsNull(ciId).orElse(null);
            emit(DomainEventTypes.TICKET_STATUS_CHANGED, link, ci, DomainEvent.Severity.INFO);

            if (link.getStatusCategory() == CiTicketLink.StatusCategory.RESOLVED) {
                emit(DomainEventTypes.TICKET_RESOLVED, link, ci, DomainEvent.Severity.INFO);
            } else if (link.getStatusCategory() == CiTicketLink.StatusCategory.CLOSED) {
                emit(DomainEventTypes.TICKET_CLOSED, link, ci, DomainEvent.Severity.INFO);
            }
        }
        return link;
    }

    private CiTicketLink upsertFromSnapshot(ItsmConfig cfg, Long ciId,
                                            ItsmAdapter.TicketSnapshot snap, Long actor) {
        CiTicketLink existing = linkRepo
                .findByConfigIdAndExternalIdAndDeletedAtIsNull(cfg.getId(), snap.externalId())
                .orElse(null);
        CiTicketLink l = existing == null ? new CiTicketLink() : existing;
        if (existing == null) {
            l.setConfigId(cfg.getId());
            l.setExternalId(snap.externalId());
            l.setCreatedAt(Instant.now());
            l.setCreatedBy(actor);
        }
        if (ciId != null) l.setCiId(ciId);
        l.setExternalUrl(snap.externalUrl());
        l.setTitle(snap.title());
        l.setStatus(snap.status());
        l.setStatusCategory(snap.statusCategory());
        l.setPriority(snap.priority());
        l.setAssignee(snap.assignee());
        l.setReporter(snap.reporter());
        l.setIssueType(snap.issueType());
        if (snap.openedAt() != null) l.setOpenedAt(snap.openedAt());
        if (snap.closedAt() != null) l.setClosedAt(snap.closedAt());
        l.setLastSyncedAt(Instant.now());
        l.setRawPayload(snap.rawPayload() == null ? new HashMap<>() : new HashMap<>(snap.rawPayload()));
        return linkRepo.save(l);
    }

    private void emit(String eventType, CiTicketLink link, Ci ci, DomainEvent.Severity sev) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("ticketId", link.getExternalId());
        payload.put("ticketUrl", link.getExternalUrl());
        payload.put("status", link.getStatus());
        payload.put("statusCategory", link.getStatusCategory() == null ? null : link.getStatusCategory().name());
        payload.put("title", link.getTitle());
        if (ci != null) {
            payload.put("ciId", ci.getId());
            payload.put("ciCode", ci.getCode());
            payload.put("ciName", ci.getName());
            payload.put("technicalOwnerId", ci.getTechnicalOwnerId());
        }
        events.publishEvent(DomainEvent.of(
                eventType, "ticket", link.getExternalId(), sev, payload, null));
    }
}
