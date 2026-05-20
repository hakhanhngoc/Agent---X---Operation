package vn.fpt.agentx.inventory.entity;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.springframework.data.annotation.CreatedBy;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedBy;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import vn.fpt.agentx.common.audit.AuditEntityListener;
import vn.fpt.agentx.common.audit.Auditable;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

@Entity
@Table(name = "ci")
@Inheritance(strategy = InheritanceType.JOINED)
@DiscriminatorColumn(name = "resource_type", discriminatorType = DiscriminatorType.STRING)
@EntityListeners({AuditingEntityListener.class, AuditEntityListener.class})
@Getter
@Setter
@NoArgsConstructor
public abstract class Ci implements Auditable {

    @Override
    public String auditEntityType() {
        return resourceType == null ? "ci" : "ci_" + resourceType.toLowerCase();
    }

    @Override
    public String auditEntityId() {
        return id == null ? null : id.toString();
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(name = "resource_type", insertable = false, updatable = false, length = 32)
    private String resourceType;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private CiStatus status = CiStatus.PLANNED;

    @Enumerated(EnumType.STRING)
    @Column(length = 32)
    private Environment environment;

    @Enumerated(EnumType.STRING)
    @Column(name = "business_criticality", length = 16)
    private BusinessCriticality businessCriticality;

    @Column(name = "technical_owner_id")
    private Long technicalOwnerId;

    @Column(name = "business_owner_id")
    private Long businessOwnerId;

    @Column(length = 128)
    private String vendor;

    @Column(name = "vendor_contact", length = 255)
    private String vendorContact;

    @Column(name = "go_live_date")
    private LocalDate goLiveDate;

    @Column(name = "warranty_expiry_date")
    private LocalDate warrantyExpiryDate;

    @Column(name = "cost_monthly", precision = 15, scale = 2)
    private BigDecimal costMonthly;

    @Type(JsonType.class)
    @Column(name = "extra_attributes", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> extraAttributes = new HashMap<>();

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
            name = "ci_tag",
            joinColumns = @JoinColumn(name = "ci_id"),
            inverseJoinColumns = @JoinColumn(name = "tag_id")
    )
    private Set<Tag> tags = new HashSet<>();

    public boolean isActive() {
        return deletedAt == null;
    }
}
