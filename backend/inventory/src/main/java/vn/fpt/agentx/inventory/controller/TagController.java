package vn.fpt.agentx.inventory.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.dto.TagDto;
import vn.fpt.agentx.inventory.service.TagService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/inventory/tags")
@RequiredArgsConstructor
public class TagController {

    private final TagService service;

    @GetMapping
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public List<TagDto> list() {
        return service.list();
    }

    @PostMapping
    @PreAuthorize("hasAuthority('tag.manage') or hasRole('ADMIN')")
    public ResponseEntity<TagDto> create(@Valid @RequestBody TagDto req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('tag.manage') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
