package vn.fpt.agentx.inventory.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.dto.relationship.GraphResponse;
import vn.fpt.agentx.inventory.dto.relationship.ImpactNode;
import vn.fpt.agentx.inventory.dto.relationship.RelationshipRequest;
import vn.fpt.agentx.inventory.dto.relationship.RelationshipResponse;
import vn.fpt.agentx.inventory.service.CiRelationshipService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/inventory/relationships")
@RequiredArgsConstructor
public class CiRelationshipController {

    private final CiRelationshipService service;

    @PostMapping
    @PreAuthorize("hasAuthority('relationship.write') or hasRole('ADMIN')")
    public ResponseEntity<RelationshipResponse> create(@Valid @RequestBody RelationshipRequest req) {
        return ResponseEntity.status(201).body(service.create(req));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('relationship.write') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/ci/{ciId}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public List<RelationshipResponse> byCi(
            @PathVariable Long ciId,
            @RequestParam(defaultValue = "true") boolean outgoing) {
        return service.findByCi(ciId, outgoing);
    }

    /** CI nào bị ảnh hưởng nếu {ciId} hỏng (downstream / dependents). */
    @GetMapping("/impact/{ciId}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public List<ImpactNode> downstreamImpact(@PathVariable Long ciId) {
        return service.downstreamImpact(ciId);
    }

    /** CI nào {ciId} đang phụ thuộc (upstream / dependencies). */
    @GetMapping("/dependencies/{ciId}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public List<ImpactNode> upstreamImpact(@PathVariable Long ciId) {
        return service.upstreamImpact(ciId);
    }

    @GetMapping("/graph/{ciId}")
    @PreAuthorize("hasAuthority('ci.read') or hasRole('ADMIN')")
    public GraphResponse graph(@PathVariable Long ciId,
                               @RequestParam(defaultValue = "2") int depth,
                               @RequestParam(defaultValue = "BOTH") String direction) {
        return service.getSubgraph(ciId, depth, direction);
    }
}
