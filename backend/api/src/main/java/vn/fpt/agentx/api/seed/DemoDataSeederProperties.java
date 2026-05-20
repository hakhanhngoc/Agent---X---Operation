package vn.fpt.agentx.api.seed;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "app.demo-data")
@Getter
@Setter
public class DemoDataSeederProperties {
    private boolean enabled = false;
    private int servers = 50;
    private int databases = 20;
    private int applications = 20;
    private int networkDevices = 10;
    private int storage = 8;
    private int sslCertificates = 12;
    private int relationships = 60;
}
