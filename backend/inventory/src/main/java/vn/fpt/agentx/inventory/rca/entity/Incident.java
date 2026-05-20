package vn.fpt.agentx.inventory.rca.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import vn.fpt.agentx.common.audit.Auditable;

import java.time.Instant;

@Entity
@Table(name = "incident")
@Getter
@Setter
@NoArgsConstructor
public class Incident implements Auditable {

    public enum Severity { ERROR, WARNING, INFO }
    public enum Status   { OPEN, INVESTIGATING, RESOLVED, CLOSED }
    public enum Source   { MANUAL, MONITORING, TICKET }

    @Override public String auditEntityType() { return "incident"; }
    @Override public String auditEntityId()   { return id == null ? null : id.toString(); }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 512)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Severity severity;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.OPEN;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private Source source;

    @Column(name = "source_ref", length = 255)
    private String sourceRef;

    @Column(name = "ci_id")
    private Long ciId;

    @Column(name = "opened_at", nullable = false)
    private Instant openedAt = Instant.now();

    @Column(name = "opened_by")
    private Long openedBy;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "closed_by")
    private Long closedBy;

    @Column(columnDefinition = "TEXT")
    private String resolution;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Version
    private Long version;

    @PreUpdate
    void touch() { this.updatedAt = Instant.now(); }
}
