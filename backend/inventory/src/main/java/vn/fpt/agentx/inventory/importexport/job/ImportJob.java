package vn.fpt.agentx.inventory.importexport.job;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Type;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "import_job")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ImportJob {

    public enum Status { PENDING, VALIDATING, IMPORTING, SUCCESS, FAILED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "resource_type", nullable = false, length = 32)
    private String resourceType;

    @Column(name = "file_name", length = 255)
    private String fileName;

    @Column(name = "file_size_bytes")
    private Long fileSizeBytes;

    @Column(name = "total_rows")
    private Integer totalRows;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    @Builder.Default
    private Status status = Status.PENDING;

    @Column(name = "error_count", nullable = false)
    private int errorCount;

    @Type(JsonType.class)
    @Column(name = "error_report", columnDefinition = "jsonb")
    private List<Map<String, Object>> errorReport;

    @Column(name = "started_at", nullable = false)
    @Builder.Default
    private Instant startedAt = Instant.now();

    @PrePersist
    void prePersist() {
        if (startedAt == null) startedAt = Instant.now();
        if (status == null) status = Status.PENDING;
    }

    @Column(name = "finished_at")
    private Instant finishedAt;

    @Column(name = "user_id")
    private Long userId;
}
