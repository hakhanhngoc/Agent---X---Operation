package vn.fpt.agentx.inventory.contract.dto;

import vn.fpt.agentx.inventory.contract.entity.Contract;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

public record ContractResponse(
        Long id,
        String code,
        String title,
        String vendor,
        String vendorContact,
        String contractNo,
        Contract.Type contractType,
        LocalDate startDate,
        LocalDate endDate,
        Boolean autoRenew,
        Integer renewalNoticeDays,
        BigDecimal value,
        String currency,
        String paymentTerms,
        String attachmentUrl,
        String notes,
        Long ownerId,
        Contract.Status status,
        Long daysUntilExpiry,
        List<CiLinkSummary> linkedCis
) {
    public record CiLinkSummary(Long id, String code, String name, String resourceType) {}

    public static ContractResponse from(Contract c) {
        long days = c.getEndDate() == null
                ? 0
                : LocalDate.now().until(c.getEndDate()).getDays() +
                  LocalDate.now().until(c.getEndDate()).toTotalMonths() * 30L;
        // Simpler:
        days = c.getEndDate() == null ? 0 : java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), c.getEndDate());

        List<CiLinkSummary> cis = c.getLinkedCis() == null ? List.of()
                : c.getLinkedCis().stream()
                    .map(ci -> new CiLinkSummary(ci.getId(), ci.getCode(), ci.getName(), ci.getResourceType()))
                    .collect(Collectors.toList());

        return new ContractResponse(
                c.getId(), c.getCode(), c.getTitle(), c.getVendor(), c.getVendorContact(),
                c.getContractNo(), c.getContractType(), c.getStartDate(), c.getEndDate(),
                c.getAutoRenew(), c.getRenewalNoticeDays(), c.getValue(), c.getCurrency(),
                c.getPaymentTerms(), c.getAttachmentUrl(), c.getNotes(), c.getOwnerId(),
                c.getStatus(), days, cis);
    }

    @SuppressWarnings("unused")
    private static Set<Long> ciIds(Set<vn.fpt.agentx.inventory.entity.Ci> cis) {
        return cis == null ? Set.of() : cis.stream().map(vn.fpt.agentx.inventory.entity.Ci::getId).collect(Collectors.toSet());
    }
}
