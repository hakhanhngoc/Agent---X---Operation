package vn.fpt.agentx.inventory.monitoring.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.inventory.monitoring.entity.CiMonitoringLink;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;
import vn.fpt.agentx.inventory.monitoring.repository.CiMonitoringLinkRepository;
import vn.fpt.agentx.inventory.monitoring.repository.MonitoringSourceRepository;
import vn.fpt.agentx.inventory.monitoring.source.MonitoringSource;
import vn.fpt.agentx.inventory.monitoring.source.MonitoringSourceRegistry;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Poll mỗi source theo {@code poll_interval_seconds}. Pilot: 1 scheduler chạy mỗi 30s,
 * scan source và fetch health cho tất cả link.
 *
 * Phase 7+ nên thay bằng Quartz để mỗi source có schedule riêng.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MonitoringSyncJob {

    private final MonitoringSourceRepository sourceRepo;
    private final CiMonitoringLinkRepository linkRepo;
    private final MonitoringSourceRegistry registry;
    private final CiHealthService healthService;
    private final ApplicationEventPublisher events;

    @Scheduled(fixedDelayString = "${app.monitoring.sync.poll-ms:30000}",
               initialDelayString = "${app.monitoring.sync.initial-delay-ms:45000}")
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void run() {
        List<MonitoringSourceEntity> sources = sourceRepo.findByEnabledTrueAndDeletedAtIsNull();
        if (sources.isEmpty()) return;
        log.debug("MonitoringSyncJob: scanning {} sources", sources.size());
        Instant now = Instant.now();
        for (MonitoringSourceEntity src : sources) {
            if (src.getLastPollAt() != null) {
                long elapsed = (now.toEpochMilli() - src.getLastPollAt().toEpochMilli()) / 1000;
                if (elapsed < src.getPollIntervalSeconds()) continue;
            }
            try {
                pollSource(src);
                markPollOk(src.getId());
            } catch (Exception ex) {
                log.warn("Monitoring source {} poll failed: {}", src.getCode(), ex.getMessage());
                markPollFailed(src.getId(), ex.getMessage());
                emitSourceFailed(src, ex.getMessage());
            }
        }
    }

    private void pollSource(MonitoringSourceEntity src) throws Exception {
        MonitoringSource impl = registry.forType(src.getType());
        List<CiMonitoringLink> links = linkRepo.findBySourceIdAndEnabledTrue(src.getId());
        for (CiMonitoringLink link : links) {
            try {
                MonitoringSource.HealthReading r = impl.fetchHealth(src, link.getExternalRef());
                Map<String, Object> metrics = r.metrics() == null ? new HashMap<>() : new HashMap<>(r.metrics());
                healthService.updateSnapshot(link.getCiId(), src.getId(),
                        r.status(), r.severity(), r.message(), metrics);
            } catch (Exception linkErr) {
                log.debug("Fetch health failed for ci={} src={} ref={}: {}",
                        link.getCiId(), src.getCode(), link.getExternalRef(), linkErr.getMessage());
            }
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markPollOk(Long sourceId) {
        sourceRepo.findById(sourceId).ifPresent(s -> {
            s.setLastPollAt(Instant.now());
            s.setLastPollStatus(MonitoringSourceEntity.PollStatus.OK);
            s.setLastPollError(null);
            sourceRepo.save(s);
        });
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markPollFailed(Long sourceId, String error) {
        sourceRepo.findById(sourceId).ifPresent(s -> {
            s.setLastPollAt(Instant.now());
            s.setLastPollStatus(MonitoringSourceEntity.PollStatus.FAILED);
            s.setLastPollError(error == null ? "unknown" : error.substring(0, Math.min(error.length(), 4000)));
            sourceRepo.save(s);
        });
    }

    private void emitSourceFailed(MonitoringSourceEntity src, String error) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("sourceId", src.getId());
        payload.put("sourceCode", src.getCode());
        payload.put("sourceName", src.getName());
        payload.put("error", error);
        events.publishEvent(DomainEvent.of(
                DomainEventTypes.MONITORING_SOURCE_FAILED, "monitoring_source", src.getId(),
                DomainEvent.Severity.ERROR, payload, null));
    }
}
