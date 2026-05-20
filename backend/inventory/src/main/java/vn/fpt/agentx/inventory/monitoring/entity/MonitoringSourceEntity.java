package vn.fpt.agentx.inventory.monitoring.entity;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "monitoring_source")
@Getter
@Setter
@NoArgsConstructor
public class MonitoringSourceEntity {

    public enum Type { ZABBIX, PROMETHEUS }
    public enum PollStatus { OK, FAILED, UNKNOWN }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 255)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Type type;

    @Column(name = "base_url", nullable = false, length = 512)
    private String baseUrl;

    @Column(name = "auth_token", length = 512)
    private String authToken;

    @Column(length = 128)
    private String username;

    @Column(name = "password_enc", length = 512)
    private String passwordEnc;

    @Column(name = "timeout_ms", nullable = false)
    private Integer timeoutMs = 5000;

    @Column(nullable = false)
    private Boolean enabled = true;

    @Column(name = "poll_interval_seconds", nullable = false)
    private Integer pollIntervalSeconds = 60;

    @org.hibernate.annotations.Type(JsonType.class)
    @Column(name = "extra_config", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> extraConfig = new HashMap<>();

    @Column(name = "last_poll_at")
    private Instant lastPollAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "last_poll_status", length = 16)
    private PollStatus lastPollStatus;

    @Column(name = "last_poll_error", columnDefinition = "TEXT")
    private String lastPollError;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(name = "updated_by")
    private Long updatedBy;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Version
    private Long version;
}
