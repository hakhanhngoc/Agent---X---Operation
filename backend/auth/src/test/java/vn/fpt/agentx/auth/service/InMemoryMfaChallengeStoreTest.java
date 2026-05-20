package vn.fpt.agentx.auth.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("InMemoryMfaChallengeStore — token unforgeability + single-use")
class InMemoryMfaChallengeStoreTest {

    private final InMemoryMfaChallengeStore store = new InMemoryMfaChallengeStore();

    @Test
    @DisplayName("Issued token resolves back to userId and is single-use")
    void issue_peek_consume() {
        String t = store.issue(42L);
        assertThat(t).isNotBlank();
        assertThat(store.peek(t)).isEqualTo(42L);

        store.consume(t);
        assertThat(store.peek(t)).isNull();
    }

    @Test
    @DisplayName("Unknown / blank / malformed token returns null (no oracle for userId)")
    void unknown_token() {
        assertThat(store.peek(null)).isNull();
        assertThat(store.peek("")).isNull();
        assertThat(store.peek("garbage-not-a-real-token")).isNull();
        // Old insecure format (mfa-userId-...) MUST NOT be honoured.
        assertThat(store.peek("mfa-1-1700000000000-deadbeef")).isNull();
    }

    @Test
    @DisplayName("Issuing repeatedly for the same userId yields high-entropy distinct tokens")
    void tokens_are_distinct_and_high_entropy() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 200; i++) {
            seen.add(store.issue(7L));
        }
        assertThat(seen).hasSize(200);
        // base64url no-padding of 32 random bytes is 43 chars
        for (String t : seen) {
            assertThat(t).hasSize(43);
            // Token must not advertise the userId — old insecure format was "mfa-{userId}-..."
            assertThat(t).doesNotStartWith("mfa-");
        }
    }
}
