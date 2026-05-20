package vn.fpt.agentx.inventory.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.dto.sslcertificate.CiSslCertificateCreateRequest;
import vn.fpt.agentx.inventory.dto.sslcertificate.CiSslCertificateResponse;
import vn.fpt.agentx.inventory.dto.sslcertificate.CiSslCertificateUpdateRequest;
import vn.fpt.agentx.inventory.service.CiSslCertificateService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/inventory/ssl-certificates")
@RequiredArgsConstructor
public class CiSslCertificateController {

    private final CiSslCertificateService service;

    @GetMapping
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public PageResponse<CiSslCertificateResponse> list(@ModelAttribute CiSearchFilter filter, Pageable pageable) {
        return PageResponse.from(service.search(filter, pageable));
    }

    /** Cert sắp hết hạn — phục vụ dashboard widget. */
    @GetMapping("/expiring")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public List<CiSslCertificateResponse> expiring(@RequestParam(defaultValue = "60") int days) {
        return service.expiringWithinDays(days);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public CiSslCertificateResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public ResponseEntity<CiSslCertificateResponse> create(@Valid @RequestBody CiSslCertificateCreateRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.write') or hasRole('ADMIN')")
    public CiSslCertificateResponse update(@PathVariable Long id, @Valid @RequestBody CiSslCertificateUpdateRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('ci.delete') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.softDelete(id);
        return ResponseEntity.noContent().build();
    }
}
