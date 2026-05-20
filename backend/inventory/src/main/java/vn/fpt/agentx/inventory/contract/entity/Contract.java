package vn.fpt.agentx.inventory.contract.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.CreatedBy;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedBy;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import vn.fpt.agentx.common.audit.AuditEntityListener;
import vn.fpt.agentx.common.audit.Auditable;
import vn.fpt.agentx.inventory.entity.Ci;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "contract")
@EntityListeners({AuditingEntityListener.class, AuditEntityListener.class})
@Getter
@Setter
@NoArgsConstructor
public class Contract implements Auditable {

    public enum Type { WARRANTY, SUPPORT, MAINTENANCE, LEASE, SLA, LICENSE, OTHER }
    public enum Status { DRAFT, ACTIVE, EXPIRED, TERMINATED }

    @Override public String auditEntityType() { return "contract"; }
    @Override public String auditEntityId()   { return id == null ? null : id.toString(); }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(nullable = false, length = 255)
    private String vendor;

    @Column(name = "vendor_contact", length = 255)
    private String vendorContact;

    @Column(name = "contract_no", length = 128)
    private String contractNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "contract_type", nullable = false, length = 32)
    private Type contractType;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;

    @Column(name = "auto_renew", nullable = false)
    private Boolean autoRenew = false;

    @Column(name = "renewal_notice_days", nullable = false)
    private Integer renewalNoticeDays = 30;

    @Column(precision = 15, scale = 2)
    private BigDecimal value;

    @Column(length = 8)
    private String currency = "VND";

    @Column(name = "payment_terms", length = 64)
    private String paymentTerms;

    @Column(name = "attachment_url", length = 512)
    private String attachmentUrl;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "owner_id")
    private Long ownerId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private Status status = Status.ACTIVE;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @CreatedBy
    @Column(name = "created_by", updatable = false)
    private Long createdBy;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @LastModifiedBy
    @Column(name = "updated_by")
    private Long updatedBy;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Version
    private Long version;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "ci_contract",
            joinColumns = @JoinColumn(name = "contract_id"),
            inverseJoinColumns = @JoinColumn(name = "ci_id")
    )
    private Set<Ci> linkedCis = new HashSet<>();
}
