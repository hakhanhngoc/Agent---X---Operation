package vn.fpt.agentx.inventory.contract.dto;

import jakarta.validation.constraints.*;
import vn.fpt.agentx.inventory.contract.entity.Contract;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;

public record ContractRequest(
        @NotBlank @Size(max = 64) String code,
        @NotBlank @Size(max = 255) String title,
        @NotBlank @Size(max = 255) String vendor,
        @Size(max = 255) String vendorContact,
        @Size(max = 128) String contractNo,
        @NotNull Contract.Type contractType,
        @NotNull LocalDate startDate,
        @NotNull LocalDate endDate,
        Boolean autoRenew,
        @Min(0) @Max(365) Integer renewalNoticeDays,
        @DecimalMin("0.0") BigDecimal value,
        @Size(max = 8) String currency,
        @Size(max = 64) String paymentTerms,
        @Size(max = 512) String attachmentUrl,
        String notes,
        Long ownerId,
        Contract.Status status,
        Set<Long> linkedCiIds
) {}
