package vn.fpt.agentx.common.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.fpt.agentx.common.dto.PageResponse;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;

@RestController
@RequestMapping("/api/v1/audit-logs")
@RequiredArgsConstructor
@Slf4j
public class AuditLogController {

    private static final int EXPORT_MAX_ROWS = 50_000;

    private final AuditLogRepository repo;
    private final ObjectMapper objectMapper;

    @GetMapping
    @PreAuthorize("hasAuthority('audit.read') or hasRole('ADMIN')")
    public PageResponse<AuditLogResponse> search(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String action,
            Pageable pageable) {
        Instant since = from != null ? from : Instant.now().minus(30, ChronoUnit.DAYS);
        Instant until = to != null ? to : Instant.now();
        return PageResponse.from(repo.search(since, until, userId, entityType, action, pageable)
                .map(AuditLogResponse::from));
    }

    @GetMapping("/by-entity")
    @PreAuthorize("hasAuthority('audit.read') or hasRole('ADMIN') or hasAuthority('ci.read')")
    public PageResponse<AuditLogResponse> byEntity(
            @RequestParam String entityType,
            @RequestParam String entityId,
            Pageable pageable) {
        return PageResponse.from(repo.findByEntityTypeAndEntityIdOrderByOccurredAtDesc(entityType, entityId, pageable)
                .map(AuditLogResponse::from));
    }

    @GetMapping("/entity-types")
    @PreAuthorize("hasAuthority('audit.read') or hasRole('ADMIN')")
    public List<String> entityTypes() {
        return repo.findDistinctEntityTypes();
    }

    /**
     * Export filtered audit log to CSV (UTF-8 with BOM so Excel reads Vietnamese diacritics).
     * Capped at {@link #EXPORT_MAX_ROWS} rows — older entries are truncated.
     */
    @GetMapping("/export")
    @PreAuthorize("hasAuthority('audit.read') or hasRole('ADMIN') or hasAuthority('ci.read')")
    public ResponseEntity<byte[]> export(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String entityId,
            @RequestParam(required = false) String action) {

        Instant since = from != null ? from : Instant.now().minus(365, ChronoUnit.DAYS);
        Instant until = to != null ? to : Instant.now();

        Pageable pageable = PageRequest.of(0, EXPORT_MAX_ROWS, Sort.by(Sort.Direction.DESC, "occurredAt"));
        Page<AuditLog> page;
        if (entityType != null && entityId != null) {
            page = repo.findByEntityTypeAndEntityIdOrderByOccurredAtDesc(entityType, entityId, pageable);
        } else {
            page = repo.search(since, until, userId, entityType, action, pageable);
        }

        byte[] csv = toCsv(page.getContent());

        String filename = "audit-log-" + DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss")
                .withZone(java.time.ZoneOffset.UTC).format(Instant.now()) + ".csv";

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    private byte[] toCsv(List<AuditLog> rows) {
        StringBuilder sb = new StringBuilder(rows.size() * 200);
        sb.append('﻿'); // UTF-8 BOM for Excel
        sb.append("occurred_at,user_id,username,action,entity_type,entity_id,ip_address,request_id,before_value,after_value\n");
        for (AuditLog r : rows) {
            csvField(sb, r.getOccurredAt() == null ? "" : r.getOccurredAt().toString());
            csvField(sb, r.getUserId() == null ? "" : r.getUserId().toString());
            csvField(sb, r.getUsername());
            csvField(sb, r.getAction());
            csvField(sb, r.getEntityType());
            csvField(sb, r.getEntityId());
            csvField(sb, r.getIpAddress());
            csvField(sb, r.getRequestId());
            csvField(sb, jsonOrEmpty(r.getBeforeValue()));
            csvField(sb, jsonOrEmpty(r.getAfterValue()));
            // trim trailing comma and add newline
            sb.setCharAt(sb.length() - 1, '\n');
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static void csvField(StringBuilder sb, String value) {
        if (value == null) {
            sb.append(',');
            return;
        }
        boolean needsQuote = value.indexOf(',') >= 0 || value.indexOf('"') >= 0
                || value.indexOf('\n') >= 0 || value.indexOf('\r') >= 0;
        if (needsQuote) {
            sb.append('"').append(value.replace("\"", "\"\"")).append('"');
        } else {
            sb.append(value);
        }
        sb.append(',');
    }

    private String jsonOrEmpty(Object value) {
        if (value == null) return "";
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return "";
        }
    }
}
