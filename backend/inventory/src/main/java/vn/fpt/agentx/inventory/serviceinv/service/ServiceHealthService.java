package vn.fpt.agentx.inventory.serviceinv.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.entity.Ci;
import vn.fpt.agentx.inventory.monitoring.entity.CiHealthSnapshot;
import vn.fpt.agentx.inventory.monitoring.service.CiHealthService;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.serviceinv.dto.ServiceHealthResponse;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceCiLink;
import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance;
import vn.fpt.agentx.inventory.serviceinv.repository.ServiceCiLinkRepository;
import vn.fpt.agentx.inventory.serviceinv.repository.ServiceInstanceRepository;

import java.util.*;

/**
 * Aggregate health của 1 Service từ tất cả CI đang link.
 *
 * Rule:
 *  - 0 CI link → UNKNOWN
 *  - bất kỳ CI status=DOWN  → OUTAGE
 *  - bất kỳ CI status=DEGRADED → DEGRADED
 *  - tất cả UP → UP
 *  - còn lại (mix UNKNOWN) → UNKNOWN
 *
 * Pilot: derive on-demand, không cache riêng. Tận dụng cache 30s của
 * {@link CiHealthService} cho từng CI. Phase 10 sẽ thêm cache layer riêng cho service.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ServiceHealthService {

    private final ServiceInstanceRepository serviceRepo;
    private final ServiceCiLinkRepository linkRepo;
    private final CiRepository ciRepo;
    private final CiHealthService ciHealthService;
    private final ApplicationEventPublisher events;

    @Transactional
    public ServiceHealthResponse getHealth(Long serviceId) {
        ServiceInstance svc = serviceRepo.findByIdAndDeletedAtIsNull(serviceId)
                .orElseThrow(() -> ResourceNotFoundException.byId("service", serviceId));

        List<ServiceCiLink> links = linkRepo.findAllByServiceIdAndDeletedAtIsNull(serviceId);
        List<ServiceHealthResponse.CiHealthSummary> summaries = new ArrayList<>(links.size());

        int down = 0, degraded = 0, unknown = 0;
        for (ServiceCiLink l : links) {
            CiHealthSnapshot.Status ciStatus = CiHealthSnapshot.Status.UNKNOWN;
            try {
                var ciHealth = ciHealthService.getHealth(l.getCiId());
                if (ciHealth != null && ciHealth.overallStatus() != null) {
                    ciStatus = ciHealth.overallStatus();
                }
            } catch (Exception e) {
                log.debug("ciHealthService.getHealth({}) failed: {}", l.getCiId(), e.getMessage());
            }
            switch (ciStatus) {
                case DOWN     -> down++;
                case DEGRADED -> degraded++;
                case UNKNOWN  -> unknown++;
                default       -> {}
            }
            Ci ci = ciRepo.findById(l.getCiId()).orElse(null);
            summaries.add(new ServiceHealthResponse.CiHealthSummary(
                    l.getCiId(),
                    ci == null ? null : ci.getCode(),
                    ci == null ? null : ci.getName(),
                    ciStatus.name()
            ));
        }

        ServiceInstance.HealthStatus aggregate;
        if (links.isEmpty()) {
            aggregate = ServiceInstance.HealthStatus.UNKNOWN;
        } else if (down > 0) {
            aggregate = ServiceInstance.HealthStatus.OUTAGE;
        } else if (degraded > 0) {
            aggregate = ServiceInstance.HealthStatus.DEGRADED;
        } else if (unknown == links.size()) {
            aggregate = ServiceInstance.HealthStatus.UNKNOWN;
        } else {
            aggregate = ServiceInstance.HealthStatus.UP;
        }

        // Update + emit event nếu state đổi
        ServiceInstance.HealthStatus previous = svc.getHealthStatus();
        if (previous != aggregate) {
            svc.setHealthStatus(aggregate);
            serviceRepo.save(svc);
            emitHealthEvent(svc, previous, aggregate);
        }

        return new ServiceHealthResponse(
                serviceId, aggregate,
                links.size(), down, degraded, unknown,
                summaries
        );
    }

    private void emitHealthEvent(ServiceInstance svc, ServiceInstance.HealthStatus from, ServiceInstance.HealthStatus to) {
        String eventType;
        DomainEvent.Severity severity;
        if (to == ServiceInstance.HealthStatus.OUTAGE) {
            eventType = DomainEventTypes.SERVICE_OUTAGE;
            severity = DomainEvent.Severity.ERROR;
        } else if (to == ServiceInstance.HealthStatus.DEGRADED) {
            eventType = DomainEventTypes.SERVICE_DEGRADED;
            severity = DomainEvent.Severity.WARNING;
        } else if (to == ServiceInstance.HealthStatus.UP
                && (from == ServiceInstance.HealthStatus.OUTAGE || from == ServiceInstance.HealthStatus.DEGRADED)) {
            eventType = DomainEventTypes.SERVICE_RECOVERED;
            severity = DomainEvent.Severity.INFO;
        } else {
            return; // không emit cho transition UP→UNKNOWN hoặc UNKNOWN→UP
        }
        events.publishEvent(DomainEvent.of(
                eventType, "service", svc.getId(), severity,
                Map.of(
                        "code", svc.getCode(),
                        "name", svc.getName(),
                        "from", from.name(),
                        "to", to.name(),
                        "customer", svc.getCustomerName() == null ? "" : svc.getCustomerName()
                ),
                null
        ));
    }
}
