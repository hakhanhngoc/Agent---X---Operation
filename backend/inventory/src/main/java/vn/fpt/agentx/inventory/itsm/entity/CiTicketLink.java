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
@Table(name = "ci_ticket_link")
@Getter
@Setter
@NoArgsConstructor
public class CiTicketLink {

    public enum StatusCategory { OPEN, IN_PROGRESS, RESOLVED, CLOSED, UNKNOWN }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ci_id")
    private Long ciId;

    @Column(name = "config_id", nullable = false)
    private Long configId;

    @Column(name = "external_id", nullable = false, length = 64)
    private String externalId;

    @Column(name = "external_url", length = 1024)
    private String externalUrl;

    @Column(length = 500)
    private String title;

    @Column(length = 64)
    private String status;

    @Enumerated(EnumType.STRING)
    @Column(name = "status_category", length = 32)
    private StatusCategory statusCategory;

    @Column(length = 32)
    private String priority;

    @Column(length = 255)
    private String assignee;

    @Column(length = 255)
    private String reporter;

    @Column(name = "issue_type", length = 64)
    private String issueType;

    @Column(name = "opened_at")
    private Instant openedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "last_synced_at", nullable = false)
    private Instant lastSyncedAt = Instant.now();

    @org.hibernate.annotations.Type(JsonType.class)
    @Column(name = "raw_payload", columnDefinition = "jsonb")
    private Map<String, Object> rawPayload = new HashMap<>();

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "deleted_at")
    private Instant deletedAt;
}
