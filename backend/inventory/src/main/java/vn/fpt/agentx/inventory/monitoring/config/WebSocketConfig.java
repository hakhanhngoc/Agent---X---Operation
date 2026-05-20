package vn.fpt.agentx.inventory.monitoring.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * STOMP over WebSocket.
 *
 * - Client endpoint: {@code ws://host:8080/ws} (SockJS fallback enabled).
 * - Broker prefix: {@code /topic} → push từ server qua {@link
 *   org.springframework.messaging.simp.SimpMessagingTemplate#convertAndSend}.
 * - App prefix: {@code /app} → client-to-server commands (chưa dùng ở Phase 4).
 *
 * Auth: pilot mở public cho ws handshake (vì JWT khó pass qua WS upgrade khi dùng SockJS).
 * Phase 9 chuyển sang token query param + STOMP CONNECT header.
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic");
        config.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*")
                .withSockJS();
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*");
    }
}
