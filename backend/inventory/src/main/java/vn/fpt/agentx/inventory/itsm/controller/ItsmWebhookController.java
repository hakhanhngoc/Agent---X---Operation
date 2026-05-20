package vn.fpt.agentx.inventory.itsm.controller;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.inventory.itsm.service.ItsmWebhookService;

import java.util.HashMap;
import java.util.Map;

/**
 * Inbound webhook từ Jira/ServiceNow.
 *
 * URL format: {@code POST /api/v1/itsm/webhook/{configId}}
 * Header: {@code X-Hub-Signature-256: sha256=<hmac>} (Jira) hoặc tự khai báo (SN).
 * HMAC: SHA256({@code webhook_secret}, raw body) — check trong service.
 *
 * Public endpoint (không cần JWT) vì webhook gọi từ ngoài. Signature verify thay cho auth.
 */
@RestController
@RequestMapping("/api/v1/itsm/webhook")
@RequiredArgsConstructor
@Slf4j
public class ItsmWebhookController {

    private final ItsmWebhookService webhookService;

    @PostMapping(value = "/{configId}", consumes = "*/*")
    public ResponseEntity<Map<String, Boolean>> receive(
            @PathVariable Long configId,
            @RequestBody String body,
            @RequestHeader(value = "X-Hub-Signature-256", required = false) String jiraSig,
            @RequestHeader(value = "X-AgentX-Signature", required = false) String customSig,
            HttpServletRequest req) {
        Map<String, String> headers = new HashMap<>();
        var names = req.getHeaderNames();
        while (names.hasMoreElements()) {
            String n = names.nextElement();
            headers.put(n.toLowerCase(), req.getHeader(n));
        }
        String sig = jiraSig != null ? jiraSig : customSig;
        try {
            webhookService.receive(configId, body, headers, sig);
        } catch (Exception ex) {
            log.warn("ITSM webhook config={} failed: {}", configId, ex.getMessage());
            return ResponseEntity.badRequest().body(Map.of("ok", false));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }
}
