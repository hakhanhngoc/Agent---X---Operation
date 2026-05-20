package vn.fpt.agentx.inventory.importexport.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.importexport.job.ImportJob;
import vn.fpt.agentx.inventory.importexport.job.ImportJobRepository;
import vn.fpt.agentx.inventory.importexport.job.ImportJobResponse;
import vn.fpt.agentx.inventory.importexport.job.ImportJobService;

@RestController
@RequestMapping("/api/v1/inventory/import-jobs")
@RequiredArgsConstructor
public class ImportJobController {

    private final ImportJobRepository repo;
    private final ImportJobService service;

    @GetMapping
    @PreAuthorize("hasAuthority('ci.import') or hasRole('ADMIN')")
    public PageResponse<ImportJobResponse> list(
            @RequestParam(required = false) String resourceType,
            @RequestParam(required = false) Boolean mineOnly,
            Pageable pageable) {
        Page<ImportJob> jobs;
        if (Boolean.TRUE.equals(mineOnly)) {
            jobs = repo.findByUserIdOrderByStartedAtDesc(SecurityUtils.currentUserId(), pageable);
        } else if (resourceType != null && !resourceType.isBlank()) {
            jobs = repo.findByResourceTypeOrderByStartedAtDesc(resourceType, pageable);
        } else {
            jobs = repo.findAll(pageable);
        }
        return PageResponse.from(jobs.map(ImportJobResponse::from));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.import') or hasRole('ADMIN')")
    public ImportJobResponse get(@PathVariable Long id) {
        return ImportJobResponse.from(service.getById(id));
    }
}
