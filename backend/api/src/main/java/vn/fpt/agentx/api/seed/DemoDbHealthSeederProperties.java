package vn.fpt.agentx.api.seed;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/**
 * Bật/tắt Demo Database Health Check seeder.
 * Set <code>app.demo-db-health.enabled=true</code> để seeder chạy 1 lần khi BE start.
 * Seeder idempotent: chỉ insert CI chưa tồn tại theo code.
 */
@Configuration
@ConfigurationProperties(prefix = "app.demo-db-health")
@Getter
@Setter
public class DemoDbHealthSeederProperties {
    private boolean enabled = false;
}
