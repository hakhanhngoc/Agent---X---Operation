package vn.fpt.agentx.inventory.importexport.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.importexport.cloudresource.CloudResourceExportService;
import vn.fpt.agentx.inventory.importexport.cloudresource.CloudResourceImportService;
import vn.fpt.agentx.inventory.importexport.common.ImportResult;

import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/v1/inventory/cloud-resources")
@RequiredArgsConstructor
public class CloudResourceImportExportController {

    private static final MediaType XLSX = MediaType.parseMediaType(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    private final CloudResourceImportService importService;
    private final CloudResourceExportService exportService;

    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('ci.import') or hasRole('ADMIN')")
    public ImportResult importExcel(@RequestParam("file") MultipartFile file) {
        return importService.importFile(file, SecurityUtils.currentUserId());
    }

    @GetMapping(value = "/export", produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    @PreAuthorize("hasAuthority('ci.export') or hasRole('ADMIN')")
    public ResponseEntity<byte[]> exportExcel(@ModelAttribute CiSearchFilter filter,
                                              @RequestParam(defaultValue = "vi") String lang) {
        byte[] data = exportService.export(filter, lang);
        return ResponseEntity.ok().contentType(XLSX)
                .header(HttpHeaders.CONTENT_DISPOSITION, attachment("cloud-resources"))
                .body(data);
    }

    @GetMapping(value = "/template", produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    @PreAuthorize("hasAuthority('ci.import') or hasRole('ADMIN')")
    public ResponseEntity<byte[]> downloadTemplate(@RequestParam(defaultValue = "vi") String lang) {
        byte[] data = exportService.downloadTemplate(lang);
        return ResponseEntity.ok().contentType(XLSX)
                .header(HttpHeaders.CONTENT_DISPOSITION, attachment("cloud-resource-template"))
                .body(data);
    }

    private String attachment(String name) {
        String filename = name + "-" + java.time.LocalDate.now() + ".xlsx";
        return "attachment; filename*=UTF-8''" + java.net.URLEncoder.encode(filename, StandardCharsets.UTF_8);
    }
}
