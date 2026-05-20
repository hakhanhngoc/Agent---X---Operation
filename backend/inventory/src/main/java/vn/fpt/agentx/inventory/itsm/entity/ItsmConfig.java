package vn.fpt.agentx.inventory.itsm.entity;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "itsm_config")
@Getter
@Setter
@NoArgsConstructor
public class ItsmConfig {

    public enum System { JIRA, SERVICENOW }
    public enum TestStatus { OK, FAILED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 255)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private System system;

    @Column(name = "base_url", nullable = false, length = 512)
    private String baseUrl;

    @Column(name = "auth_token", length = 2048)
    private String authToken;

    @Column(length = 255)
    private String username;

    @Column(name = "password_enc", length = 512)
    private String passwordEnc;

    @Column(name = "project_key", length = 64)
    private String projectKey;

    @Column(name = "default_issue_type", length = 64)
    private String defaultIssueType;

    @Column(name = "webhook_secret", length = 255)
    private String webhookSecret;

    @org.hibernate.annotations.Type(JsonType.class)
    @Column(name = "field_mapping", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> fieldMapping = new HashMap<>();

    @Column(nullable = false)
    private Boolean enabled = true;

    @Column(name = "last_test_at")
    private Instant lastTestAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "last_test_status", length = 16)
    private TestStatus lastTestStatus;

    @Column(name = "last_test_error", columnDefinition = "TEXT")
    private String lastTestError;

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
