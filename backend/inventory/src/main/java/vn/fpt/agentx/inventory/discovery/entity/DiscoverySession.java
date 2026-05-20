package vn.fpt.agentx.inventory.discovery.entity;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "discovery_session")
@Getter
@Setter
@NoArgsConstructor
public class DiscoverySession {

    public enum ProbeType { SNMP_SCAN, SSH_PROBE, WINRM_PROBE, FILE_IMPORT, MANUAL_BATCH }
    public enum Status { PENDING, RUNNING, COMPLETED, FAILED, CANCELLED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "probe_type", nullable = false, length = 32)
    private ProbeType probeType;

    @Column(name = "target_scope", columnDefinition = "TEXT")
    private String targetScope;

    @Column(name = "credential_id")
    private Long credentialId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.PENDING;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @org.hibernate.annotations.Type(JsonType.class)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> summary = new HashMap<>();

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "triggered_by")
    private Long triggeredBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
