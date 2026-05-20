package vn.fpt.agentx.inventory.rca.entity;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "incident_event")
@Getter
@Setter
@NoArgsConstructor
public class IncidentEvent {

    public enum EventType { OPENED, COMMENT, STATUS_CHANGE, SUSPECT_ADDED, RUNBOOK_APPLIED, RESOLVED, CLOSED, REOPENED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "incident_id", nullable = false)
    private Long incidentId;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 32)
    private EventType type;

    @Column(columnDefinition = "TEXT")
    private String message;

    @org.hibernate.annotations.Type(JsonType.class)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> metadata = new HashMap<>();

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt = Instant.now();

    @Column(name = "occurred_by")
    private Long occurredBy;
}
