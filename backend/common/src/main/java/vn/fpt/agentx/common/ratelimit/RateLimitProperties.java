package vn.fpt.agentx.common.ratelimit;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "app.security.rate-limit")
@Getter
@Setter
public class RateLimitProperties {

    private boolean enabled = true;

    private Bucket login = new Bucket(10, 60);
    private Bucket loginPerUser = new Bucket(5, 60);
    private Bucket api = new Bucket(300, 60);

    @Getter
    @Setter
    public static class Bucket {
        private int capacity;
        private int refillSeconds;

        public Bucket() {}
        public Bucket(int capacity, int refillSeconds) {
            this.capacity = capacity;
            this.refillSeconds = refillSeconds;
        }
    }
}
