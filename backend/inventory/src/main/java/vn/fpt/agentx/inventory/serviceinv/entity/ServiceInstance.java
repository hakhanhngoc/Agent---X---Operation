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
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Service instance — 1 CFS hoặc 1 RFS đã được provision cho khách hàng / hạ tầng.
 *
 * Class đặt tên {@code ServiceInstance} để tránh nhầm với Spring {@code @Service}.
 * Bảng DB là {@code service}.
 */
@Entity
@Table(name = "service")
@EntityListeners({AuditingEntityListener.class, AuditEntityListener.class})
@Getter
@Setter
@NoArgsConstructor
public class ServiceInstance implements Auditable {

    public enum ServiceType { CFS, RFS }
    public enum State { PLANNED, DESIGNED, RESERVED, ACTIVE, SUSPENDED, TERMINATED }
    public enum Criticality { CRITICAL, HIGH, MEDIUM, LOW }
    public enum HealthStatus { UP, DEGRADED, OUTAGE, UNKNOWN }

    @Override public String auditEntityType() { return "service"; }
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
    @Column(name = "service_type", nullable = false, length = 16)
    private ServiceType serviceType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private State state = State.PLANNED;

    @Column(name = "specification_id")
    private Long specificationId;

    @Column(name = "customer_name", length = 255)
    private String customerName;

    @Column(name = "customer_ref", length = 128)
    private String customerRef;

    @Enumerated(EnumType.STRING)
    @Column(name = "business_criticality", length = 16)
    private Criticality businessCriticality;

    @Column(name = "sla_target_pct", precision = 5, scale = 2)
    private BigDecimal slaTargetPct;

    @Column(name = "sla_current_pct", precision = 5, scale = 2)
    private BigDecimal slaCurrentPct;

    @Enumerated(EnumType.STRING)
    @Column(name = "health_status", nullable = false, length = 16)
    private HealthStatus healthStatus = HealthStatus.UNKNOWN;

    @Column(name = "start_date")
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(name = "technical_owner_id")
    private Long technicalOwnerId;

    @Column(name = "business_owner_id")
    private Long businessOwnerId;

    @Type(JsonType.class)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> characteristics = new HashMap<>();

    @Type(JsonType.class)
    @Column(columnDefinition = "jsonb", nullable = false)
    private List<String> tags = new ArrayList<>();

    @Column(columnDefinition = "TEXT")
    private String notes;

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
