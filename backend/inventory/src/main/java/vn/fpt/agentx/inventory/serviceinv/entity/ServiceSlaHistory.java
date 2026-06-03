package vn.fpt.agentx.inventory.serviceinv.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Daily roll-up SLA per service. Job batch tính uptime % từ CI health snapshot.
 * Pilot: aggregator chưa implement — bảng dùng để FE show empty state, sẵn schema
 * cho job background ở phase sau.
 */
@Entity
@Table(name = "service_sla_history",
        uniqueConstraints = @UniqueConstraint(name = "uk_sla_history_period",
                columnNames = {"service_id", "period_start", "period_end"}))
@Getter
@Setter
@NoArgsConstructor
public class ServiceSlaHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "service_id", nullable = false)
    private Long serviceId;

    @Column(name = "period_start", nullable = false)
    private Instant periodStart;

    @Column(name = "period_end", nullable = false)
    private Instant periodEnd;

    @Column(name = "uptime_seconds", nullable = false)
    private Long uptimeSeconds;

    @Column(name = "downtime_seconds", nullable = false)
    private Long downtimeSeconds;

    @Column(name = "sla_actual_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal slaActualPct;

    @Column(name = "sla_target_pct", precision = 5, scale = 2)
    private BigDecimal slaTargetPct;

    @Column(nullable = false)
    private Boolean breached = false;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
