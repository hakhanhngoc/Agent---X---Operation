package vn.fpt.agentx.inventory.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "ci_software_license")
@DiscriminatorValue(ResourceType.SOFTWARE_LICENSE)
@PrimaryKeyJoinColumn(name = "ci_id")
@Getter
@Setter
@NoArgsConstructor
public class CiSoftwareLicense extends Ci {

    @Column(nullable = false, length = 255)
    private String product;

    @Column(name = "license_type", nullable = false, length = 32)
    private String licenseType;

    /** Encrypt at app layer (AES-GCM). Pilot: lưu plaintext có giới hạn truy cập; Phase 9 chuyển Vault. */
    @Column(name = "license_key", length = 512)
    private String licenseKey;

    @Column(length = 128)
    private String publisher;

    @Column(name = "seats_total")
    private Integer seatsTotal;

    @Column(name = "seats_used")
    private Integer seatsUsed;

    @Column(name = "purchase_date")
    private LocalDate purchaseDate;

    @Column(name = "activation_date")
    private LocalDate activationDate;

    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    @Column(name = "renewal_date")
    private LocalDate renewalDate;

    @Column(name = "cost_total", precision = 15, scale = 2)
    private BigDecimal costTotal;

    @Column(name = "cost_currency", length = 8)
    private String costCurrency = "VND";

    @Column(name = "contract_number", length = 128)
    private String contractNumber;

    @Column(name = "support_contact", length = 255)
    private String supportContact;
}
