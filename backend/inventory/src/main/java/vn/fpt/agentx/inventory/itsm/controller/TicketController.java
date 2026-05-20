package vn.fpt.agentx.inventory.itsm.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.itsm.dto.CreateTicketRequest;
import vn.fpt.agentx.inventory.itsm.dto.LinkTicketRequest;
import vn.fpt.agentx.inventory.itsm.dto.TicketResponse;
import vn.fpt.agentx.inventory.itsm.service.TicketService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/itsm")
@RequiredArgsConstructor
public class TicketController {

    private final TicketService service;

    @GetMapping("/ci/{ciId}/tickets")
    @PreAuthorize("hasAuthority('itsm.read') or hasAuthority('ci.read') or hasRole('ADMIN')")
    public List<TicketResponse> listForCi(@PathVariable Long ciId) {
        return service.listForCi(ciId);
    }

    @PostMapping("/tickets")
    @PreAuthorize("hasAuthority('itsm.create_ticket') or hasRole('ADMIN')")
    public ResponseEntity<TicketResponse> create(@Valid @RequestBody CreateTicketRequest req) {
        return ResponseEntity.status(201).body(service.createTicket(req));
    }

    @PostMapping("/tickets/link")
    @PreAuthorize("hasAuthority('itsm.create_ticket') or hasRole('ADMIN')")
    public TicketResponse link(@Valid @RequestBody LinkTicketRequest req) {
        return service.linkExisting(req);
    }

    @DeleteMapping("/tickets/{linkId}")
    @PreAuthorize("hasAuthority('itsm.create_ticket') or hasRole('ADMIN')")
    public ResponseEntity<Void> unlink(@PathVariable Long linkId) {
        service.unlink(linkId);
        return ResponseEntity.noContent().build();
    }
}
