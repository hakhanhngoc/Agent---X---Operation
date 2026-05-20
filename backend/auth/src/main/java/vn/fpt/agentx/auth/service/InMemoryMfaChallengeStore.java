package vn.fpt.agentx.auth.service;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Fallback used when Redis is not available (integration tests, single-node dev without Redis).
 * Identical contract to {@link RedisMfaChallengeStore} but state is kept in-process and lost on
 * restart. The TTL is enforced lazily on read. Not safe for multi-instance deployments.
 */
public class InMemoryMfaChallengeStore implements MfaChallengeStore {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final long TTL_MILLIS = 5 * 60_000L;
    private static final int TOKEN_BYTES = 32;

    private final Map<String, Entry> store = new ConcurrentHashMap<>();

    @Override
    public String issue(Long userId) {
        byte[] buf = new byte[TOKEN_BYTES];
        RANDOM.nextBytes(buf);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(buf);
        store.put(token, new Entry(userId, System.currentTimeMillis() + TTL_MILLIS));
        return token;
    }

    @Override
    public Long peek(String challengeToken) {
        if (challengeToken == null) return null;
        Entry e = store.get(challengeToken);
        if (e == null) return null;
        if (System.currentTimeMillis() > e.expiresAt) {
            store.remove(challengeToken);
            return null;
        }
        return e.userId;
    }

    @Override
    public void consume(String challengeToken) {
        if (challengeToken == null) return;
        store.remove(challengeToken);
    }

    private record Entry(Long userId, long expiresAt) {}
}
