package vn.fpt.agentx.inventory.rca.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "rca_rule")
@Getter
@Setter
@NoArgsConstructor
public class RcaRule {

    public enum Strategy { SELF, UPSTREAM, DOWNSTREAM, TAG_MATCH, SAME_DC }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private Boolean enabled = true;

    @Column(nullable = false)
    private Integer priority = 100;

    @Column(name = "when_event_type", length = 64)
    private String whenEventType;

    @Column(name = "when_severity", length = 16)
    private String whenSeverity;

    @Column(name = "when_resource_type", length = 32)
    private String whenResourceType;

    @Column(name = "when_tag", length = 128)
    private String whenTag;

    @Enumerated(EnumType.STRING)
    @Column(name = "then_suspect_strategy", nullable = false, length = 32)
    private Strategy thenSuspectStrategy;

    @Column(name = "then_weight", nullable = false)
    private Integer thenWeight = 50;

    @Column(name = "then_max_depth", nullable = false)
    private Integer thenMaxDepth = 3;

    @Column(name = "then_runbook_id")
    private Long thenRunbookId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    void touch() { this.updatedAt = Instant.now(); }
}
