package vn.fpt.agentx.common.ratelimit;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import vn.fpt.agentx.common.context.RequestContext;
import vn.fpt.agentx.common.dto.ErrorResponse;

import java.io.IOException;
import java.time.Instant;
import java.util.List;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
@RequiredArgsConstructor
@Slf4j
public class RateLimitFilter extends OncePerRequestFilter {

    private final RateLimitProperties props;
    private final SlidingWindowRateLimiter limiter;
    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        if (!props.isEnabled() || "OPTIONS".equalsIgnoreCase(request.getMethod())) {
            chain.doFilter(request, response);
            return;
        }
        String path = request.getRequestURI();
        String ip = extractIp(request);
        RateLimitProperties.Bucket bucket = pickBucket(path);
        if (bucket == null) {
            chain.doFilter(request, response);
            return;
        }
        int windowMs = bucket.getRefillSeconds() * 1000;
        String key = "ip:" + ip + ":" + bucketKey(path);
        if (!limiter.allow(key, bucket.getCapacity(), windowMs)) {
            long retry = limiter.retryAfterSeconds(key, windowMs);
            log.warn("Rate limit hit ip={} path={} retryAfter={}s requestId={}",
                    ip, path, retry, RequestContext.getRequestId());
            writeError(response, retry);
            return;
        }
        chain.doFilter(request, response);
    }

    private RateLimitProperties.Bucket pickBucket(String path) {
        if (path.startsWith("/api/v1/auth/login")
                || path.startsWith("/api/v1/auth/mfa/verify")
                || path.startsWith("/api/v1/auth/refresh")) {
            return props.getLogin();
        }
        if (path.startsWith("/api/")) {
            return props.getApi();
        }
        return null;
    }

    private String bucketKey(String path) {
        if (path.startsWith("/api/v1/auth/")) return "auth";
        return "api";
    }

    private static String extractIp(HttpServletRequest req) {
        String forwarded = req.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return req.getRemoteAddr();
    }

    private void writeError(HttpServletResponse response, long retryAfter) throws IOException {
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setHeader("Retry-After", String.valueOf(retryAfter));
        ErrorResponse body = new ErrorResponse(
                Instant.now(),
                429,
                "Too Many Requests",
                "auth.error.rate_limited",
                null,
                RequestContext.getRequestId(),
                List.of()
        );
        objectMapper.writeValue(response.getOutputStream(), body);
    }
}
