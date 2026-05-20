package vn.fpt.agentx.auth.service;

/**
 * Short-lived store for MFA challenge tokens. After successful credentials check the server
 * issues an opaque token tied to the user's id with a TTL (default 5 minutes). The token is
 * consumed exactly once when the user submits a valid OTP — failed OTP attempts may either
 * keep the challenge alive (configurable) or invalidate it; current contract: challenge stays
 * valid until TTL expires so the user can retype an OTP.
 *
 * Production: Redis-backed implementation ({@code RedisMfaChallengeStore}). When Redis is not
 * available (e.g. integration tests), an in-memory fallback ({@code InMemoryMfaChallengeStore})
 * is wired in.
 */
public interface MfaChallengeStore {

    /**
     * Create + persist a new challenge for {@code userId}. Returns the opaque token to hand to
     * the client. The token is unforgeable (cryptographic random); the server never trusts what
     * it parses out of the string.
     */
    String issue(Long userId);

    /**
     * Look up the userId associated with {@code challengeToken}. Returns {@code null} if the
     * token is unknown, expired, or already consumed.
     */
    Long peek(String challengeToken);

    /**
     * Single-use: delete the challenge after successful OTP verification.
     */
    void consume(String challengeToken);
}
