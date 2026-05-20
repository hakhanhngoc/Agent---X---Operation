package vn.fpt.agentx.inventory.monitoring.entity;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Type;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "ci_health_snapshot")
@Getter
@Setter
@NoArgsConstructor
public class CiHealthSnapshot {

    public enum Status { UP, DOWN, DEGRADED, UNKNOWN }
    public enum Severity { INFO, WARNING, ERROR }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ci_id", nullable = false)
    private Long ciId;

    @Column(name = "source_id", nullable = false)
    private Long sourceId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.UNKNOWN;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Severity severity = Severity.INFO;

    @Column(columnDefinition = "TEXT")
    private String message;

    @Type(JsonType.class)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> metrics = new HashMap<>();

    @Column(name = "polled_at", nullable = false)
    private Instant polledAt = Instant.now();

    @Column(name = "last_changed_at", nullable = false)
    private Instant lastChangedAt = Instant.now();
}
