package vn.fpt.agentx.auth.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.StringRedisTemplate;
import vn.fpt.agentx.auth.service.InMemoryMfaChallengeStore;
import vn.fpt.agentx.auth.service.MfaChallengeStore;
import vn.fpt.agentx.auth.service.RedisMfaChallengeStore;

/**
 * Wires the MFA challenge store backend. Production picks the Redis-backed implementation when a
 * {@link StringRedisTemplate} bean is available; tests (Redis auto-config excluded) fall back to
 * an in-process store with identical contract.
 */
@Configuration
@Slf4j
public class MfaChallengeStoreConfig {

    @Bean
    @ConditionalOnBean(StringRedisTemplate.class)
    public MfaChallengeStore redisMfaChallengeStore(StringRedisTemplate redis) {
        log.info("MFA challenge store backend: Redis");
        return new RedisMfaChallengeStore(redis);
    }

    @Bean
    @ConditionalOnMissingBean(MfaChallengeStore.class)
    public MfaChallengeStore inMemoryMfaChallengeStore() {
        log.warn("MFA challenge store backend: in-memory (Redis unavailable). " +
                "This is acceptable for tests and single-node dev, but not for production.");
        return new InMemoryMfaChallengeStore();
    }
}
