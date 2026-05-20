package vn.fpt.agentx.inventory.monitoring.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "ci_monitoring_link")
@Getter
@Setter
@NoArgsConstructor
public class CiMonitoringLink {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ci_id", nullable = false)
    private Long ciId;

    @Column(name = "source_id", nullable = false)
    private Long sourceId;

    @Column(name = "external_ref", nullable = false, length = 255)
    private String externalRef;

    @Column(name = "auto_matched", nullable = false)
    private Boolean autoMatched = false;

    @Column(nullable = false)
    private Boolean enabled = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "created_by")
    private Long createdBy;
}
