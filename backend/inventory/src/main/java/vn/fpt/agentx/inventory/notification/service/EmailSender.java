package vn.fpt.agentx.inventory.notification.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;

/**
 * Gửi email qua Spring Mail.
 *
 * Bật khi {@code app.notification.email.enabled=true} VÀ có cấu hình {@code spring.mail.host}.
 * Pilot: chỉ plain text. Phase 7+ chuyển sang MimeMessage HTML.
 */
@Component
@ConditionalOnProperty(name = "app.notification.email.enabled", havingValue = "true")
@RequiredArgsConstructor
@Slf4j
public class EmailSender implements DeliverySender {

    private final JavaMailSender mailSender;
    private final NotificationTemplateService templates;

    @Value("${app.notification.email.from:no-reply@agentx.local}")
    private String fromAddress;

    @Value("${app.notification.email.default-locale:vi}")
    private String defaultLocale;

    @Override
    public NotificationDelivery.Channel channel() { return NotificationDelivery.Channel.EMAIL; }

    @Override
    public void send(NotificationEvent event, NotificationDelivery delivery) throws Exception {
        if (delivery.getTarget() == null || delivery.getTarget().isBlank()) {
            throw new IllegalStateException("Email delivery target empty");
        }
        NotificationTemplateService.Rendered r = templates.render(event,
                NotificationDelivery.Channel.EMAIL, defaultLocale);
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(fromAddress);
        msg.setTo(delivery.getTarget());
        msg.setSubject(r.subject() == null ? event.getEventType() : r.subject());
        msg.setText(r.body() == null ? "" : r.body());
        mailSender.send(msg);
        log.debug("Email sent to {} for event {}", delivery.getTarget(), event.getEventType());
    }
}
