package vn.fpt.agentx.inventory.rca.entity;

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

import java.time.Instant;

@Entity
@Table(name = "runbook")
@EntityListeners({AuditingEntityListener.class, AuditEntityListener.class})
@Getter
@Setter
@NoArgsConstructor
public class Runbook implements Auditable {

    @Override public String auditEntityType() { return "runbook"; }
    @Override public String auditEntityId()   { return id == null ? null : id.toString(); }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 512)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String body;

    // Postgres TEXT[] — chuyển sang JSONB ở V11 để Hibernate 6 mapping đơn giản
    // (StringArrayType của hibernate-types-60 không tương thích Hibernate 6).
    @org.hibernate.annotations.Type(com.vladmihalcea.hibernate.type.json.JsonType.class)
    @Column(name = "tags", columnDefinition = "jsonb")
    private java.util.List<String> tags;

    @Column(name = "applies_to_resource_type", length = 32)
    private String appliesToResourceType;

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
