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
@Table(name = "discovery_finding")
@Getter
@Setter
@NoArgsConstructor
public class DiscoveryFinding {

    public enum FindingType { SERVER, NETWORK_DEVICE, STORAGE, OTHER }
    public enum MatchStatus { NEW, MATCHED, CONFLICTING, IGNORED }
    public enum ApplyAction { CREATED, UPDATED, SKIPPED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "session_id", nullable = false)
    private Long sessionId;

    @Enumerated(EnumType.STRING)
    @Column(name = "finding_type", nullable = false, length = 32)
    private FindingType findingType;

    @Column(length = 255)
    private String hostname;

    @Column(length = 255)
    private String fqdn;

    @Column(length = 45)
    private String ip;

    @Column(length = 17)
    private String mac;

    @Column(name = "serial_number", length = 128)
    private String serialNumber;

    @Column(length = 128)
    private String vendor;

    @Column(length = 128)
    private String model;

    @org.hibernate.annotations.Type(JsonType.class)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> fingerprint = new HashMap<>();

    @Enumerated(EnumType.STRING)
    @Column(name = "match_status", nullable = false, length = 32)
    private MatchStatus matchStatus = MatchStatus.NEW;

    @Column(name = "matched_ci_id")
    private Long matchedCiId;

    @Column(name = "match_reason", columnDefinition = "TEXT")
    private String matchReason;

    @Column(nullable = false)
    private Boolean applied = false;

    @Column(name = "applied_at")
    private Instant appliedAt;

    @Column(name = "applied_by")
    private Long appliedBy;

    @Enumerated(EnumType.STRING)
    @Column(name = "apply_action", length = 32)
    private ApplyAction applyAction;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
