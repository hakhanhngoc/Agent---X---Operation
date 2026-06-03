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
 * DAG cha-con giữa các service. Vd CFS "FTTH 100M" COMPOSED_OF
 * RFS "VLAN-2034" và RFS "Static-Route-X". Cycle check ở service layer.
 */
@Entity
@Table(name = "service_relationship",
        uniqueConstraints = @UniqueConstraint(name = "uk_service_rel",
                columnNames = {"parent_id", "child_id", "relation_type"}))
@EntityListeners(AuditingEntityListener.class)
@Getter
@Setter
@NoArgsConstructor
public class ServiceRelationship {

    public enum RelationType { COMPOSED_OF, DEPENDS_ON }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "parent_id", nullable = false)
    private Long parentId;

    @Column(name = "child_id", nullable = false)
    private Long childId;

    @Enumerated(EnumType.STRING)
    @Column(name = "relation_type", nullable = false, length = 32)
    private RelationType relationType = RelationType.COMPOSED_OF;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @CreatedBy
    @Column(name = "created_by", updatable = false)
    private Long createdBy;
}
