package vn.fpt.agentx.inventory.notification.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.inventory.contract.entity.Contract;
import vn.fpt.agentx.inventory.contract.repository.ContractRepository;
import vn.fpt.agentx.inventory.entity.CiSoftwareLicense;
import vn.fpt.agentx.inventory.entity.CiSslCertificate;
import vn.fpt.agentx.inventory.notification.event.DomainEvent;
import vn.fpt.agentx.inventory.notification.event.DomainEventTypes;
import vn.fpt.agentx.inventory.repository.CiSoftwareLicenseRepository;
import vn.fpt.agentx.inventory.repository.CiSslCertificateRepository;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;

/**
 * Scheduled job phát hiện SSL / License / Contract sắp/đã hết hạn → emit DomainEvent.
 *
 * Chạy daily lúc 02:00 UTC (mặc định). Threshold thông báo (ngày trước expiry):
 * mặc định 30/60/90. Override qua property {@code app.notification.expiring.thresholds}.
 *
 * De-dup: pilot không lưu state — chạy hàng ngày sẽ emit lại event cho cùng SSL. Subscriber
 * tự ý quyết định lọc trùng (vd: filter theo entityId trong 24h). Phase 7 nâng cấp lên
 * bảng {@code notification_dedupe} hoặc Redis SET.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ExpiringAlertsJob {

    private static final int[] THRESHOLDS = {0, 7, 30, 60, 90};

    private final CiSslCertificateRepository sslRepo;
    private final CiSoftwareLicenseRepository licenseRepo;
    private final ContractRepository contractRepo;
    private final ApplicationEventPublisher events;

    /** Chạy hàng ngày 02:00 (theo timezone của Spring app). */
    @Scheduled(cron = "${app.notification.expiring.cron:0 0 2 * * *}")
    @Transactional(readOnly = true)
    public void run() {
        log.info("ExpiringAlertsJob start");
        int sslCount = scanSsl();
        int licCount = scanLicenses();
        int ctrCount = scanContracts();
        log.info("ExpiringAlertsJob done — ssl={} license={} contract={}", sslCount, licCount, ctrCount);
    }

    private int scanSsl() {
        LocalDate threshold = LocalDate.now().plusDays(THRESHOLDS[THRESHOLDS.length - 1]);
        var list = sslRepo.findByDeletedAtIsNullAndValidToLessThanEqualOrderByValidToAsc(threshold);
        int n = 0;
        for (CiSslCertificate c : list) {
            if (c.getValidTo() == null) continue;
            long daysLeft = ChronoUnit.DAYS.between(LocalDate.now(), c.getValidTo());
            String eventType = daysLeft < 0 ? DomainEventTypes.SSL_EXPIRED : DomainEventTypes.SSL_EXPIRING;
            DomainEvent.Severity sev = daysLeft < 0 ? DomainEvent.Severity.ERROR
                    : daysLeft <= 7 ? DomainEvent.Severity.WARNING
                    : DomainEvent.Severity.INFO;
            Map<String, Object> payload = new HashMap<>();
            payload.put("commonName", c.getCommonName());
            payload.put("validTo", c.getValidTo().toString());
            payload.put("daysLeft", daysLeft);
            payload.put("issuer", c.getIssuer());
            payload.put("ciId", c.getId());
            events.publishEvent(DomainEvent.of(
                    eventType, "ssl_certificate", c.getId(), sev, payload, null));
            n++;
        }
        return n;
    }

    private int scanLicenses() {
        LocalDate threshold = LocalDate.now().plusDays(THRESHOLDS[THRESHOLDS.length - 1]);
        var list = licenseRepo.findByDeletedAtIsNullAndExpiryDateLessThanEqualOrderByExpiryDateAsc(threshold);
        int n = 0;
        for (CiSoftwareLicense l : list) {
            if (l.getExpiryDate() == null) continue;
            long daysLeft = ChronoUnit.DAYS.between(LocalDate.now(), l.getExpiryDate());
            String eventType = daysLeft < 0 ? DomainEventTypes.LICENSE_EXPIRED : DomainEventTypes.LICENSE_EXPIRING;
            DomainEvent.Severity sev = daysLeft < 0 ? DomainEvent.Severity.ERROR
                    : daysLeft <= 7 ? DomainEvent.Severity.WARNING
                    : DomainEvent.Severity.INFO;
            Map<String, Object> payload = new HashMap<>();
            payload.put("product", l.getProduct());
            payload.put("publisher", l.getPublisher());
            payload.put("expiryDate", l.getExpiryDate().toString());
            payload.put("daysLeft", daysLeft);
            payload.put("ciId", l.getId());
            events.publishEvent(DomainEvent.of(
                    eventType, "software_license", l.getId(), sev, payload, null));
            n++;
        }
        return n;
    }

    private int scanContracts() {
        LocalDate threshold = LocalDate.now().plusDays(THRESHOLDS[THRESHOLDS.length - 1]);
        var list = contractRepo.findActiveExpiringBefore(threshold);
        int n = 0;
        for (Contract c : list) {
            if (c.getEndDate() == null) continue;
            long daysLeft = ChronoUnit.DAYS.between(LocalDate.now(), c.getEndDate());
            String eventType = daysLeft < 0 ? DomainEventTypes.CONTRACT_EXPIRED : DomainEventTypes.CONTRACT_EXPIRING;
            DomainEvent.Severity sev = daysLeft < 0 ? DomainEvent.Severity.ERROR
                    : daysLeft <= 7 ? DomainEvent.Severity.WARNING
                    : DomainEvent.Severity.INFO;
            Map<String, Object> payload = new HashMap<>();
            payload.put("code", c.getCode());
            payload.put("title", c.getTitle());
            payload.put("vendor", c.getVendor());
            payload.put("endDate", c.getEndDate().toString());
            payload.put("daysLeft", daysLeft);
            payload.put("contractType", c.getContractType().name());
            events.publishEvent(DomainEvent.of(
                    eventType, "contract", c.getId(), sev, payload, c.getOwnerId()));
            n++;
        }
        return n;
    }
}
