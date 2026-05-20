package vn.fpt.agentx;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import vn.fpt.agentx.common.ratelimit.SlidingWindowRateLimiter;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("Rate limit filter")
@TestPropertySource(properties = {
        "app.security.rate-limit.enabled=true",
        "app.security.rate-limit.login.capacity=3",
        "app.security.rate-limit.login.refill-seconds=60"
})
class RateLimitIntegrationTest extends IntegrationTestBase {

    @Autowired
    SlidingWindowRateLimiter limiter;

    @Test
    @DisplayName("Login vượt capacity → 429 với Retry-After header và messageKey rate_limited")
    void login_rate_limited() throws Exception {
        // Reset state — sliding window keyed by IP
        // (Mock requests có thể share IP; capacity = 3 nên request 4 phải bị chặn.)

        String body = objectMapper.writeValueAsString(Map.of(
                "username", "wrong-user", "password", "wrong-pwd"));

        // 3 lần đầu — không 429 (sai pass → 401 từ AuthService)
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/v1/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isUnauthorized());
        }

        // Lần 4: 429 + Retry-After + messageKey
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.message").value("auth.error.rate_limited"));
    }

    @Test
    @DisplayName("SlidingWindowRateLimiter unit: 5 hits / capacity=3 → allow=T,T,T,F,F")
    void sliding_window_unit() {
        String key = "test:" + System.nanoTime();
        for (int i = 0; i < 3; i++) {
            assertThat(limiter.allow(key, 3, 60_000));
        }
        // Bucket đầy
        assertThat(!limiter.allow(key, 3, 60_000));
        assertThat(!limiter.allow(key, 3, 60_000));
        // retryAfter > 0
        assertThat(limiter.retryAfterSeconds(key, 60_000) > 0);
    }

    private static void assertThat(boolean cond) {
        if (!cond) throw new AssertionError("assertion failed");
    }
}
