package vn.fpt.agentx.inventory.entity;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Type;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "ci_application")
@DiscriminatorValue(ResourceType.APPLICATION)
@PrimaryKeyJoinColumn(name = "ci_id")
@Getter
@Setter
@NoArgsConstructor
public class CiApplication extends Ci {

    @Column(name = "app_name", nullable = false, length = 255)
    private String appName;

    @Column(name = "version", length = 64)
    private String appVersion;

    @Column(name = "app_type", length = 32)
    private String appType;        // WEB, MOBILE, DESKTOP, MICROSERVICE, BATCH_JOB

    @Column(length = 512)
    private String url;

    @Column(name = "tech_stack", length = 255)
    private String techStack;

    @Column(length = 128)
    private String framework;

    @Column(name = "repository_url", length = 512)
    private String repositoryUrl;

    @Column(name = "cicd_pipeline_url", length = 512)
    private String cicdPipelineUrl;

    @Column(name = "user_count")
    private Integer userCount;

    @Column(name = "sla_uptime_percent", precision = 5, scale = 2)
    private BigDecimal slaUptimePercent;

    @Column(name = "license_type", length = 32)
    private String licenseType;

    @Column(name = "license_count")
    private Integer licenseCount;

    @Column(name = "license_expiry_date")
    private LocalDate licenseExpiryDate;

    @Column(name = "license_cost", precision = 15, scale = 2)
    private BigDecimal licenseCost;

    @Column(length = 128)
    private String department;

    // ── Deployment identity (V15 + V16) — phục vụ Inventory Discovery match ──
    // (host, port, install_path, container_name) định danh instance này trong CMDB.
    // container_name chỉ set với Docker container — non-Docker app để null.
    // Match strict 4-key khi container_name có, 3-key cho non-Docker app.
    @Column(length = 255)
    private String host;

    @Column(name = "port")
    private Integer port;

    @Column(name = "install_path", length = 1024)
    private String installPath;

    @Column(name = "container_name", length = 255)
    private String containerName;

    // ── Health check config (V17) — Application Agent dùng để chọn profile probe ──
    // Profile: GENERIC_HTTP (default) | SPRING_BOOT_ACTUATOR | NODE_HEALTH_JSON |
    //          NGINX_STATUS | WEB_PAGE_ASSERT | REST_API_MULTI | TOMCAT_MANAGER |
    //          PROMETHEUS_METRICS.
    @Column(name = "health_check_profile", length = 32)
    private String healthCheckProfile;

    // JSONB: profile-specific config + optional "extras" array cho cross-cutting check
    // (vd DNS_RESOLVE). Pass-through tới Python agent — BE không tự parse field bên trong.
    @Type(JsonType.class)
    @Column(name = "health_check_config", columnDefinition = "jsonb")
    private Map<String, Object> healthCheckConfig = new HashMap<>();
}
