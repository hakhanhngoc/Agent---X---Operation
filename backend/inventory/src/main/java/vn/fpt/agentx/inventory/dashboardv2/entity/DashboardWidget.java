package vn.fpt.agentx.inventory.dashboardv2.entity;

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
@Table(name = "dashboard_widget")
@Getter
@Setter
@NoArgsConstructor
public class DashboardWidget {

    public enum WidgetType {
        KPI_CARD,
        COUNT_BY_DIMENSION,
        EXPIRING_LIST,
        INCIDENT_LIST,
        RECENT_ACTIVITY,
        TEXT_BLOCK
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "dashboard_id", nullable = false)
    private Long dashboardId;

    @Enumerated(EnumType.STRING)
    @Column(name = "widget_type", nullable = false, length = 32)
    private WidgetType widgetType;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(nullable = false)
    private Integer position = 0;

    @Column(nullable = false)
    private Integer cols = 4;

    @Column(nullable = false)
    private Integer rows = 2;

    @Type(JsonType.class)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> config = new HashMap<>();

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    void touch() { this.updatedAt = Instant.now(); }
}
