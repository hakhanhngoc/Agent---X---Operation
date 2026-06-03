package vn.fpt.agentx.inventory.serviceinv.entity;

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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * TMF634-lite — blueprint/catalog cho 1 service template.
 * 1 spec có thể được nhiều {@link ServiceInstance} reference.
 */
@Entity
@Table(name = "service_specification")
@EntityListeners({AuditingEntityListener.class, AuditEntityListener.class})
@Getter
@Setter
@NoArgsConstructor
public class ServiceSpecification implements Auditable {

    public enum SpecType { CFS, RFS }

    @Override public String auditEntityType() { return "service_specification"; }
    @Override public String auditEntityId()   { return id == null ? null : id.toString(); }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "spec_type", nullable = false, length = 16)
    private SpecType specType;

    @Column(length = 64)
    private String category;

    @Column(name = "version_label", length = 32)
    private String versionLabel = "1.0";

    @Column(name = "is_bundle", nullable = false)
    private Boolean isBundle = false;

    @Type(JsonType.class)
    @Column(name = "characteristics_schema", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> characteristicsSchema = new HashMap<>();

    @Column(name = "default_sla_target_pct", precision = 5, scale = 2)
    private BigDecimal defaultSlaTargetPct;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @Type(JsonType.class)
    @Column(columnDefinition = "jsonb", nullable = false)
    private List<String> tags = new ArrayList<>();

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
}
