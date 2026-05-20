package vn.fpt.agentx.inventory.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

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
}
