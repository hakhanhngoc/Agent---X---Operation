package vn.fpt.agentx;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication(scanBasePackages = "vn.fpt.agentx")
@EntityScan(basePackages = "vn.fpt.agentx")
@EnableJpaRepositories(basePackages = "vn.fpt.agentx")
@EnableJpaAuditing(auditorAwareRef = "auditorAware")
@ConfigurationPropertiesScan(basePackages = "vn.fpt.agentx")
@EnableScheduling
@EnableAsync
public class ApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(ApiApplication.class, args);
    }
}
