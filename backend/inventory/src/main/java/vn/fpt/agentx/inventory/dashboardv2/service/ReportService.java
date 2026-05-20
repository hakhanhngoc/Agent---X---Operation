package vn.fpt.agentx.inventory.dashboardv2.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.dashboardv2.entity.ReportRun;
import vn.fpt.agentx.inventory.dashboardv2.repository.ReportRunRepository;

import java.io.ByteArrayOutputStream;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.ResultSetMetaData;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Pre-built report templates. Pilot: chỉ chạy đồng bộ + lưu blob trong memory
 * (download ngay sau khi run). Phase 8+ sẽ chuyển sang Quartz scheduled + S3 storage.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ReportService {

    private final ReportRunRepository runRepo;
    private final JdbcTemplate jdbc;

    /** In-memory store cho file CSV của report run. Pilot only. */
    private final Map<Long, byte[]> blobs = new ConcurrentHashMap<>();

    public record Template(String code, String name, String sql) {}

    private static final Map<String, Template> TEMPLATES = Map.of(
            "INVENTORY_SUMMARY", new Template(
                "INVENTORY_SUMMARY",
                "Tổng quan inventory theo loại CI",
                """
                SELECT resource_type AS "Loại",
                       COUNT(*) AS "Tổng",
                       SUM(CASE WHEN status = 'IN_USE' THEN 1 ELSE 0 END) AS "Đang sử dụng",
                       SUM(CASE WHEN status = 'MAINTENANCE' THEN 1 ELSE 0 END) AS "Bảo trì",
                       SUM(CASE WHEN status = 'RETIRED' THEN 1 ELSE 0 END) AS "Ngừng sử dụng",
                       SUM(CASE WHEN business_criticality = 'CRITICAL' THEN 1 ELSE 0 END) AS "Critical",
                       SUM(CASE WHEN environment = 'PROD' THEN 1 ELSE 0 END) AS "Production"
                FROM ci WHERE deleted_at IS NULL
                GROUP BY resource_type
                ORDER BY 2 DESC
                """),
            "EXPIRING_90D", new Template(
                "EXPIRING_90D",
                "Sắp hết hạn trong 90 ngày",
                """
                SELECT 'SSL' AS "Loại",
                       c.code AS "Mã CI",
                       s.common_name AS "Tên/Common Name",
                       s.valid_to AS "Hết hạn",
                       (s.valid_to - CURRENT_DATE) AS "Còn (ngày)"
                FROM ci_ssl_certificate s JOIN ci c ON c.id = s.ci_id
                WHERE c.deleted_at IS NULL AND s.valid_to <= CURRENT_DATE + 90
                UNION ALL
                SELECT 'LICENSE', c.code, l.product, l.expiry_date,
                       (l.expiry_date - CURRENT_DATE)
                FROM ci_software_license l JOIN ci c ON c.id = l.ci_id
                WHERE c.deleted_at IS NULL AND l.expiry_date IS NOT NULL AND l.expiry_date <= CURRENT_DATE + 90
                UNION ALL
                SELECT 'CONTRACT', ct.code, ct.title, ct.end_date,
                       (ct.end_date - CURRENT_DATE)
                FROM contract ct
                WHERE ct.deleted_at IS NULL AND ct.status = 'ACTIVE' AND ct.end_date <= CURRENT_DATE + 90
                ORDER BY 5 ASC
                """),
            "INCIDENT_SUMMARY", new Template(
                "INCIDENT_SUMMARY",
                "Tổng kết incident 30 ngày qua",
                """
                SELECT severity AS "Mức độ",
                       status AS "Trạng thái",
                       source AS "Nguồn",
                       COUNT(*) AS "Số incident"
                FROM incident
                WHERE opened_at >= NOW() - INTERVAL '30 days'
                GROUP BY severity, status, source
                ORDER BY severity, status
                """)
    );

    public List<Template> listTemplates() {
        return TEMPLATES.values().stream().toList();
    }

    @Transactional
    public ReportRun run(String templateCode, Map<String, Object> params) {
        Template tpl = TEMPLATES.get(templateCode);
        if (tpl == null) throw new BusinessException("report.error.unknown_template", templateCode);

        Long actor = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        ReportRun run = new ReportRun();
        run.setTemplateCode(templateCode);
        run.setName(tpl.name());
        run.setParameters(params == null ? new HashMap<>() : new HashMap<>(params));
        run.setStatus(ReportRun.Status.RUNNING);
        run.setStartedAt(Instant.now());
        run.setTriggeredBy(actor);
        run = runRepo.save(run);

        try {
            byte[] csv = executeAsCsv(tpl.sql());
            blobs.put(run.getId(), csv);
            run.setStatus(ReportRun.Status.COMPLETED);
            run.setCompletedAt(Instant.now());
            run.setFileUrl("/api/v1/reports/" + run.getId() + "/download");
            // rows count: trừ header
            int newlines = 0;
            for (byte b : csv) if (b == '\n') newlines++;
            run.setRowsCount(Math.max(0, newlines - 1));
            return runRepo.save(run);
        } catch (Exception ex) {
            run.setStatus(ReportRun.Status.FAILED);
            run.setCompletedAt(Instant.now());
            run.setErrorMessage(ex.getMessage());
            runRepo.save(run);
            log.error("Report {} failed: {}", templateCode, ex.getMessage(), ex);
            throw new BusinessException("report.error.run_failed", ex.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public ReportRun get(Long id) {
        return runRepo.findById(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("report_run", id));
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public byte[] download(Long id) {
        byte[] data = blobs.get(id);
        if (data == null) {
            // Re-run on demand if blob missing (vd: restart server làm mất cache)
            ReportRun run = get(id);
            if (run.getStatus() != ReportRun.Status.COMPLETED) {
                throw new BusinessException("report.error.not_available");
            }
            Template tpl = TEMPLATES.get(run.getTemplateCode());
            if (tpl == null) throw new BusinessException("report.error.unknown_template", run.getTemplateCode());
            data = executeAsCsv(tpl.sql());
            blobs.put(id, data);
        }
        return data;
    }

    private byte[] executeAsCsv(String sql) {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        // UTF-8 BOM cho Excel mở tiếng Việt đúng
        baos.write(0xEF); baos.write(0xBB); baos.write(0xBF);

        AtomicBoolean headerWritten = new AtomicBoolean(false);
        try (PrintWriter w = new PrintWriter(new OutputStreamWriter(baos, StandardCharsets.UTF_8))) {
            jdbc.query(sql, (ResultSet rs) -> {
                try {
                    ResultSetMetaData meta = rs.getMetaData();
                    int cols = meta.getColumnCount();
                    if (headerWritten.compareAndSet(false, true)) {
                        for (int i = 1; i <= cols; i++) {
                            if (i > 1) w.print(',');
                            w.print(csvEscape(meta.getColumnLabel(i)));
                        }
                        w.println();
                    }
                    for (int i = 1; i <= cols; i++) {
                        if (i > 1) w.print(',');
                        Object v = rs.getObject(i);
                        w.print(csvEscape(v == null ? "" : v.toString()));
                    }
                    w.println();
                } catch (SQLException e) {
                    throw new RuntimeException(e);
                }
            });
        }
        return baos.toByteArray();
    }

    private String csvEscape(String s) {
        if (s == null) return "";
        if (s.contains(",") || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
            return "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }

    @SuppressWarnings("unused")
    private Map<String, Object> stub() { return new LinkedHashMap<>(); }
}
