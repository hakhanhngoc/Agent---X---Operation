package vn.fpt.agentx.inventory.serviceinv.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.CreatedBy;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;

/**
 * M-M Service × CI. 1 service realized bởi nhiều CI với role khác nhau.
 *  HOSTS       — CI là server/container chạy service (vd ServerHA hosts RFS DB)
 *  USES        — service dùng CI (vd CFS dùng SSL cert)
 *  DEPENDS_ON  — service phụ thuộc CI (alarm CI down → service down)
 *  PROVIDES    — service được cung cấp bởi CI (vd network device provides MPLS)
 */
@Entity
@Table(name = "service_ci_link",
        uniqueConstraints = @UniqueConstraint(name = "uk_service_ci",
                columnNames = {"service_id", "ci_id", "role"}))
@EntityListeners(AuditingEntityListener.class)
@Getter
@Setter
@NoArgsConstructor
public class ServiceCiLink {

    public enum Role { HOSTS, USES, DEPENDS_ON, PROVIDES }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "service_id", nullable = false)
    private Long serviceId;

    @Column(name = "ci_id", nullable = false)
    private Long ciId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private Role role = Role.USES;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @CreatedBy
    @Column(name = "created_by", updatable = false)
    private Long createdBy;

    @Column(name = "deleted_at")
    private Instant deletedAt;
}
