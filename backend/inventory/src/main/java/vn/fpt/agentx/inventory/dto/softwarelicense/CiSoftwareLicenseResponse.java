package vn.fpt.agentx.inventory.dto.softwarelicense;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiSoftwareLicense;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.entity.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

public record CiSoftwareLicenseResponse(
        Long id, String code, String name, String description,
        CiStatus status, Environment environment, BusinessCriticality businessCriticality,
        Long technicalOwnerId, Long businessOwnerId,
        String vendor, String vendorContact,
        LocalDate goLiveDate, LocalDate warrantyExpiryDate, BigDecimal costMonthly,
        Map<String, Object> extraAttributes, Set<String> tags,

        String product, String licenseType, String publisher,
        Integer seatsTotal, Integer seatsUsed, Integer seatsAvailable,
        LocalDate purchaseDate, LocalDate activationDate,
        LocalDate expiryDate, LocalDate renewalDate,
        Integer daysUntilExpiry,
        BigDecimal costTotal, String costCurrency,
        String contractNumber, String supportContact,

        Instant createdAt, Instant updatedAt, Long version
) {
    public static CiSoftwareLicenseResponse from(CiSoftwareLicense l) {
        Integer available = (l.getSeatsTotal() == null) ? null
                : (l.getSeatsTotal() - (l.getSeatsUsed() == null ? 0 : l.getSeatsUsed()));
        Integer daysUntil = l.getExpiryDate() == null
                ? null
                : (int) java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), l.getExpiryDate());
        return new CiSoftwareLicenseResponse(
                l.getId(), l.getCode(), l.getName(), l.getDescription(),
                l.getStatus(), l.getEnvironment(), l.getBusinessCriticality(),
                l.getTechnicalOwnerId(), l.getBusinessOwnerId(),
                l.getVendor(), l.getVendorContact(),
                l.getGoLiveDate(), l.getWarrantyExpiryDate(), l.getCostMonthly(),
                l.getExtraAttributes(),
                l.getTags().stream().map(Tag::getName).collect(Collectors.toSet()),
                l.getProduct(), l.getLicenseType(), l.getPublisher(),
                l.getSeatsTotal(), l.getSeatsUsed(), available,
                l.getPurchaseDate(), l.getActivationDate(),
                l.getExpiryDate(), l.getRenewalDate(), daysUntil,
                l.getCostTotal(), l.getCostCurrency(),
                l.getContractNumber(), l.getSupportContact(),
                l.getCreatedAt(), l.getUpdatedAt(), l.getVersion()
        );
    }
}
