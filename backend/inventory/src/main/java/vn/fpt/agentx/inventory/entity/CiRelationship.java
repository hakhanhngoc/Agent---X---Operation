package vn.fpt.agentx.inventory.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "ci_relationship",
        uniqueConstraints = @UniqueConstraint(columnNames = {"source_ci_id", "target_ci_id", "relationship_type"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CiRelationship {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source_ci_id", nullable = false)
    private Long sourceCiId;

    @Column(name = "target_ci_id", nullable = false)
    private Long targetCiId;

    @Column(name = "relationship_type", nullable = false, length = 32)
    private String relationshipType;  // RUNS_ON, CONNECTS_TO, DEPENDS_ON, HOSTS, USES

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "created_by")
    private Long createdBy;
}
