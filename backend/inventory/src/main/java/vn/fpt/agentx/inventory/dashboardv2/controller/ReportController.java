package vn.fpt.agentx.inventory.dashboardv2.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.dashboardv2.dto.ReportRunResponse;
import vn.fpt.agentx.inventory.dashboardv2.entity.ReportRun;
import vn.fpt.agentx.inventory.dashboardv2.repository.ReportRunRepository;
import vn.fpt.agentx.inventory.dashboardv2.service.ReportService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reports;
    private final ReportRunRepository runRepo;

    public record TemplateDto(String code, String name) {}

    @GetMapping("/templates")
    @PreAuthorize("hasAuthority('report.read') or hasRole('ADMIN')")
    public List<TemplateDto> templates() {
        return reports.listTemplates().stream().map(t -> new TemplateDto(t.code(), t.name())).toList();
    }

    @GetMapping
    @PreAuthorize("hasAuthority('report.read') or hasRole('ADMIN')")
    public PageResponse<ReportRunResponse> list(@RequestParam(defaultValue = "0") int page,
                                                 @RequestParam(defaultValue = "25") int size) {
        return PageResponse.from(runRepo.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size))
                .map(ReportRunResponse::from));
    }

    @PostMapping("/run/{templateCode}")
    @PreAuthorize("hasAuthority('report.run') or hasRole('ADMIN')")
    public ResponseEntity<ReportRunResponse> run(@PathVariable String templateCode,
                                                  @RequestBody(required = false) Map<String, Object> params) {
        ReportRun run = reports.run(templateCode, params);
        return ResponseEntity.status(201).body(ReportRunResponse.from(run));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('report.read') or hasRole('ADMIN')")
    public ReportRunResponse get(@PathVariable Long id) {
        return ReportRunResponse.from(reports.get(id));
    }

    @GetMapping("/{id}/download")
    @PreAuthorize("hasAuthority('report.read') or hasRole('ADMIN')")
    public ResponseEntity<byte[]> download(@PathVariable Long id) {
        ReportRun run = reports.get(id);
        byte[] body = reports.download(id);
        String filename = run.getTemplateCode() + "-" + run.getId() + ".csv";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(body);
    }
}
