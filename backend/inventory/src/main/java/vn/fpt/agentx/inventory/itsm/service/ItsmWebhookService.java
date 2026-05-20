package vn.fpt.agentx.inventory.itsm.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.itsm.adapter.ItsmAdapter;
import vn.fpt.agentx.inventory.itsm.adapter.ItsmAdapterRegistry;
import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;
import vn.fpt.agentx.inventory.itsm.repository.ItsmConfigRepository;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class ItsmWebhookService {

    private final ItsmConfigRepository configRepo;
    private final ItsmAdapterRegistry registry;
    private final TicketService ticketService;

    @Transactional
    public void receive(Long configId, String body, Map<String, String> headers, String signatureHeader) {
        ItsmConfig cfg = configRepo.findByIdAndDeletedAtIsNull(configId)
                .orElseThrow(() -> ResourceNotFoundException.byId("itsm_config", configId));
        if (!Boolean.TRUE.equals(cfg.getEnabled())) {
            throw new BusinessException("itsm.error.config_disabled");
        }
        // Verify HMAC signature if config has secret
        if (cfg.getWebhookSecret() != null && !cfg.getWebhookSecret().isBlank()) {
            String expected = hmacSha256Hex(body, cfg.getWebhookSecret());
            String received = signatureHeader == null ? "" : signatureHeader.trim();
            // Accept "sha256=..." or raw hex
            if (received.startsWith("sha256=")) received = received.substring(7);
            if (!constantTimeEquals(expected, received)) {
                log.warn("ITSM webhook signature mismatch for config {} (received {})", cfg.getCode(), signatureHeader);
                throw new BusinessException("itsm.error.signature_invalid");
            }
        }

        ItsmAdapter adapter = registry.forSystem(cfg.getSystem());
        ItsmAdapter.TicketEvent event;
        try {
            event = adapter.parseWebhookPayload(cfg, body, headers);
        } catch (Exception ex) {
            log.warn("ITSM webhook parse failed for config {}: {}", cfg.getCode(), ex.getMessage());
            throw new BusinessException("itsm.error.payload_invalid", ex.getMessage());
        }
        if (event == null) {
            log.debug("ITSM webhook config {}: payload not actionable, skipping", cfg.getCode());
            return;
        }
        ticketService.applyWebhookEvent(cfg, event);
    }

    private static String hmacSha256Hex(String body, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new RuntimeException(ex);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null || a.length() != b.length()) return false;
        int r = 0;
        for (int i = 0; i < a.length(); i++) r |= a.charAt(i) ^ b.charAt(i);
        return r == 0;
    }
}
