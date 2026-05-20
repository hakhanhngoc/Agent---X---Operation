package vn.fpt.agentx.inventory.entity;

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
@Table(name = "ci_cloud_resource")
@DiscriminatorValue(ResourceType.CLOUD_RESOURCE)
@PrimaryKeyJoinColumn(name = "ci_id")
@Getter
@Setter
@NoArgsConstructor
public class CiCloudResource extends Ci {

    @Column(nullable = false, length = 32)
    private String provider;

    @Column(name = "resource_kind", nullable = false, length = 64)
    private String resourceKind;

    @Column(length = 64)
    private String region;

    @Column(name = "account_id", length = 128)
    private String accountId;

    @Column(name = "resource_id", length = 255)
    private String resourceId;

    @Column(name = "instance_type", length = 64)
    private String instanceType;

    @Column(length = 32)
    private String state;

    @Column(name = "cost_currency", length = 8)
    private String costCurrency = "USD";

    @Type(JsonType.class)
    @Column(name = "tags_json", columnDefinition = "jsonb")
    private Map<String, Object> tagsJson = new HashMap<>();

    @Column(name = "last_synced_at")
    private Instant lastSyncedAt;
}
