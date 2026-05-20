package vn.fpt.agentx.auth.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;

@RequiredArgsConstructor
@Slf4j
public class RedisMfaChallengeStore implements MfaChallengeStore {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Duration TTL = Duration.ofMinutes(5);
    private static final String KEY_PREFIX = "mfa:challenge:";
    private static final int TOKEN_BYTES = 32;

    private final StringRedisTemplate redis;

    @Override
    public String issue(Long userId) {
        byte[] buf = new byte[TOKEN_BYTES];
        RANDOM.nextBytes(buf);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(buf);
        redis.opsForValue().set(KEY_PREFIX + token, userId.toString(), TTL);
        return token;
    }

    @Override
    public Long peek(String challengeToken) {
        if (challengeToken == null || challengeToken.isBlank()) return null;
        String raw = redis.opsForValue().get(KEY_PREFIX + challengeToken);
        if (raw == null) return null;
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException e) {
            log.warn("Corrupt MFA challenge value for token: {}", challengeToken);
            return null;
        }
    }

    @Override
    public void consume(String challengeToken) {
        if (challengeToken == null || challengeToken.isBlank()) return;
        redis.delete(KEY_PREFIX + challengeToken);
    }
}
