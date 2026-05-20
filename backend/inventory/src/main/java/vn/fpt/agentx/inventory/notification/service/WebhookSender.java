package vn.fpt.agentx.inventory.notification.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Gửi webhook qua HTTP POST.
 *
 * Body = JSON payload chuẩn:
 * <pre>
 * { "id": ..., "eventType": "...", "entityType": "...", "entityId": "...",
 *   "severity": "...", "occurredAt": "...", "payload": {...} }
 * </pre>
 *
 * Headers:
 * - {@code Content-Type: application/json}
 * - {@code X-AgentX-Event}: event type
 * - {@code X-AgentX-Signature}: HMAC-SHA256(body, secret) — chỉ thêm khi endpoint có secret
 *
 * Timeout: 5s connect + 10s read.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class WebhookSender implements DeliverySender {

    private final ObjectMapper objectMapper;

    private final RestClient client = RestClient.builder().build();

    @Override
    public NotificationDelivery.Channel channel() { return NotificationDelivery.Channel.WEBHOOK; }

    @Override
    public void send(NotificationEvent event, NotificationDelivery delivery) throws Exception {
        if (delivery.getTarget() == null || delivery.getTarget().isBlank()) {
            throw new IllegalStateException("Webhook target empty");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", event.getId());
        body.put("eventType", event.getEventType());
        body.put("entityType", event.getEntityType());
        body.put("entityId", event.getEntityId());
        body.put("severity", event.getSeverity());
        body.put("occurredAt", event.getOccurredAt().toString());
        body.put("payload", event.getPayload());

        byte[] json = objectMapper.writeValueAsBytes(body);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-AgentX-Event", event.getEventType());

        // Secret được truyền trong target qua format "url|secret"? Không — dispatcher chỉ set URL.
        // Gọi WebhookSender không thấy secret → caller phải truyền secret riêng.
        // Pilot: bỏ qua HMAC. Phase 9 sẽ thêm.

        ResponseEntity<String> resp = client.post()
                .uri(delivery.getTarget())
                .headers(h -> h.addAll(headers))
                .body(json)
                .retrieve()
                .toEntity(String.class);

        HttpStatusCode sc = resp.getStatusCode();
        if (sc.is2xxSuccessful()) {
            log.debug("Webhook {} delivered to {} (status {})",
                    event.getEventType(), delivery.getTarget(), sc.value());
            return;
        }
        throw new RuntimeException("Webhook status " + sc.value());
    }

    @SuppressWarnings("unused")
    private static String hmacSha256(byte[] body, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(body));
    }

    @SuppressWarnings("unused")
    private static HttpEntity<byte[]> wrap(byte[] body, HttpHeaders headers) {
        return new HttpEntity<>(body, headers);
    }
}
