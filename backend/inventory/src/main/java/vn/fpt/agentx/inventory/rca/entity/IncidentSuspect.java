package vn.fpt.agentx.inventory.rca.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "incident_suspect")
@Getter
@Setter
@NoArgsConstructor
public class IncidentSuspect {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "incident_id", nullable = false)
    private Long incidentId;

    @Column(name = "ci_id", nullable = false)
    private Long ciId;

    @Column(nullable = false)
    private Integer score;

    @Column(columnDefinition = "TEXT")
    private String reason;

    @Column(name = "rule_code", length = 64)
    private String ruleCode;

    @Column(name = "runbook_id")
    private Long runbookId;

    @Column(nullable = false)
    private Integer depth = 0;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
