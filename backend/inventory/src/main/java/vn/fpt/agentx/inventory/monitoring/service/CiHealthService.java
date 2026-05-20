package vn.fpt.agentx.inventory.monitoring.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.monitoring.dto.CiHealthResponse;
import vn.fpt.agentx.inventory.monitoring.entity.CiHealthSnapshot;
import vn.fpt.agentx.inventory.monitoring.entity.CiMonitoringLink;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;
import vn.fpt.agentx.inventory.monitoring.repository.CiHealthSnapshotRepository;
import vn.fpt.agentx.inventory.monitoring.repository.CiMonitoringLinkRepository;
import vn.fpt.agentx.inventory.monitoring.repository.MonitoringSourceRepository;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.repository.CiRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Aggregate health của 1 CI từ tất cả nguồn đang link.
 *
 * - {@link #getHealth(Long)} đọc cache 30s (Caffeine). Nếu miss → query DB snapshot.
 * - {@link #updateSnapshot} được gọi từ {@link MonitoringSyncJob} sau mỗi lần poll.
 *   Nếu status đổi → push WebSocket + publish {@link DomainEvent} (notification engine
 *   ở Phase 3 sẽ tự gửi alert qua INBOX / EMAIL / WEBHOOK).
 *
 * Overall status rule:
 * - Bất kỳ source DOWN → overall DOWN
 * - Tất cả UP → overall UP
 * - Có source DEGRADED → overall DEGRADED
 * - Còn lại (mix UNKNOWN) → overall UNKNOWN
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CiHealthService {

    private final CiRepository ciRepository;
    private final CiHealthSnapshotRepository snapshotRepo;
    private final CiMonitoringLinkRepository linkRepo;
    private final MonitoringSourceRepository sourceRepo;
    private final ApplicationEventPublisher events;
    private final SimpMessagingTemplate messaging;

    @Value("${app.monitoring.cache-ttl-seconds:30}")
    private long cacheTtlSeconds;

    private Cache<Long, CiHealthResponse> cache;

    @org.springframework.beans.factory.annotation.Autowired
    public void initCache() {
        this.cache = Caffeine.newBuilder()
                .expireAfterWrite(Duration.ofSeconds(cacheTtlSeconds > 0 ? cacheTtlSeconds : 30))
                .maximumSize(10_000)
                .build();
    }

    @Transactional(readOnly = true)
    public CiHealthResponse getHealth(Long ciId) {
        Cache<Long, CiHealthResponse> c = cache;
        CiHealthResponse cached = c == null ? null : c.getIfPresent(ciId);
        if (cached != null) return cached;
        CiHealthResponse fresh = loadFromDb(ciId);
        if (c != null) c.put(ciId, fresh);
        return fresh;
    }

    public void invalidate(Long ciId) {
        if (cache != null) cache.invalidate(ciId);
    }

    private CiHealthResponse loadFromDb(Long ciId) {
        List<CiHealthSnapshot> snapshots = snapshotRepo.findByCiId(ciId);

        Map<Long, MonitoringSourceEntity> srcMap = new HashMap<>();
        if (!snapshots.isEmpty()) {
            sourceRepo.findAllById(snapshots.stream().map(CiHealthSnapshot::getSourceId).toList())
                    .forEach(s -> srcMap.put(s.getId(), s));
        }
        List<CiMonitoringLink> links = linkRepo.findByCiIdAndEnabledTrue(ciId);
        Map<Long, String> refMap = new HashMap<>();
        for (CiMonitoringLink l : links) refMap.put(l.getSourceId(), l.getExternalRef());

        List<CiHealthResponse.SourceHealth> perSource = new ArrayList<>();
        Instant updatedAt = null;
        for (CiHealthSnapshot s : snapshots) {
            MonitoringSourceEntity src = srcMap.get(s.getSourceId());
            perSource.add(new CiHealthResponse.SourceHealth(
                    s.getSourceId(),
                    src == null ? null : src.getCode(),
                    src == null ? null : src.getName(),
                    refMap.getOrDefault(s.getSourceId(), ""),
                    s.getStatus(), s.getSeverity(), s.getMessage(), s.getMetrics(),
                    s.getPolledAt(), s.getLastChangedAt()
            ));
            if (updatedAt == null || s.getPolledAt().isAfter(updatedAt)) updatedAt = s.getPolledAt();
        }

        CiHealthSnapshot.Status overall = aggregate(perSource);
        CiHealthSnapshot.Severity overallSev = switch (overall) {
            case DOWN -> CiHealthSnapshot.Severity.ERROR;
            case DEGRADED -> CiHealthSnapshot.Severity.WARNING;
            default -> CiHealthSnapshot.Severity.INFO;
        };
        String summary = summarize(perSource, overall);
        return new CiHealthResponse(ciId, overall, overallSev, summary, perSource, updatedAt);
    }

    private static CiHealthSnapshot.Status aggregate(List<CiHealthResponse.SourceHealth> sources) {
        if (sources.isEmpty()) return CiHealthSnapshot.Status.UNKNOWN;
        boolean anyDown = false, anyDegraded = false, anyUnknown = false, anyUp = false;
        for (var s : sources) {
            switch (s.status()) {
                case DOWN     -> anyDown = true;
                case DEGRADED -> anyDegraded = true;
                case UP       -> anyUp = true;
                case UNKNOWN  -> anyUnknown = true;
            }
        }
        if (anyDown) return CiHealthSnapshot.Status.DOWN;
        if (anyDegraded) return CiHealthSnapshot.Status.DEGRADED;
        if (anyUp && !anyUnknown) return CiHealthSnapshot.Status.UP;
        if (anyUp) return CiHealthSnapshot.Status.UP;          // mix UP+UNKNOWN → UP
        return CiHealthSnapshot.Status.UNKNOWN;
    }

    private static String summarize(List<CiHealthResponse.SourceHealth> sources, CiHealthSnapshot.Status overall) {
        if (sources.isEmpty()) return "No monitoring source linked";
        if (overall == CiHealthSnapshot.Status.UP) return sources.size() + " source(s) UP";
        return sources.stream()
                .filter(s -> s.status() != CiHealthSnapshot.Status.UP)
                .map(s -> s.sourceCode() + ":" + s.status())
                .reduce((a, b) -> a + ", " + b).orElse("");
    }

    /**
     * Upsert snapshot từ {@link MonitoringSyncJob}. Trả về {@code true} nếu status đổi.
     */
    @Transactional
    public boolean updateSnapshot(Long ciId, Long sourceId,
                                  CiHealthSnapshot.Status status,
                                  CiHealthSnapshot.Severity severity,
                                  String message,
                                  Map<String, Object> metrics) {
        CiHealthSnapshot existing = snapshotRepo.findByCiIdAndSourceId(ciId, sourceId).orElse(null);
        boolean isNew = existing == null;
        CiHealthSnapshot.Status oldStatus = existing == null ? null : existing.getStatus();
        boolean changed = existing == null || existing.getStatus() != status;

        CiHealthSnapshot snap = existing == null ? new CiHealthSnapshot() : existing;
        snap.setCiId(ciId);
        snap.setSourceId(sourceId);
        snap.setStatus(status);
        snap.setSeverity(severity);
        snap.setMessage(message);
        snap.setMetrics(metrics == null ? new HashMap<>() : new HashMap<>(metrics));
        snap.setPolledAt(Instant.now());
        if (changed) snap.setLastChangedAt(Instant.now());
        snapshotRepo.save(snap);

        invalidate(ciId);

        if (changed) {
            // Push WebSocket (sau khi tx commit thì cache đã invalidate)
            CiHealthResponse fresh = loadFromDb(ciId);
            try {
                messaging.convertAndSend("/topic/ci/" + ciId + "/health", fresh);
            } catch (Exception wsErr) {
                log.debug("WebSocket push skipped: {}", wsErr.getMessage());
            }

            // Emit domain event chỉ khi DOWN xuất hiện hoặc CI khôi phục từ DOWN/DEGRADED về UP
            if (status == CiHealthSnapshot.Status.DOWN && oldStatus != CiHealthSnapshot.Status.DOWN) {
                emitHealthDown(ciId, sourceId, message, metrics);
            } else if (oldStatus != null && oldStatus != CiHealthSnapshot.Status.UP
                    && status == CiHealthSnapshot.Status.UP) {
                emitHealthRecovered(ciId, sourceId);
            }
        }
        return changed;
    }

    private void emitHealthDown(Long ciId, Long sourceId, String message, Map<String, Object> metrics) {
        Ci ci = ciRepository.findByIdAndDeletedAtIsNull(ciId).orElse(null);
        if (ci == null) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("ciId", ciId);
        payload.put("ciCode", ci.getCode());
        payload.put("ciName", ci.getName());
        payload.put("sourceId", sourceId);
        payload.put("message", message);
        payload.put("metrics", metrics);
        payload.put("technicalOwnerId", ci.getTechnicalOwnerId());
        events.publishEvent(DomainEvent.of(
                DomainEventTypes.CI_HEALTH_DOWN, "ci", ciId,
                DomainEvent.Severity.ERROR, payload, null));
    }

    private void emitHealthRecovered(Long ciId, Long sourceId) {
        Ci ci = ciRepository.findByIdAndDeletedAtIsNull(ciId).orElse(null);
        if (ci == null) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("ciId", ciId);
        payload.put("ciCode", ci.getCode());
        payload.put("ciName", ci.getName());
        payload.put("sourceId", sourceId);
        events.publishEvent(DomainEvent.of(
                DomainEventTypes.CI_HEALTH_RECOVERED, "ci", ciId,
                DomainEvent.Severity.INFO, payload, null));
    }
}
