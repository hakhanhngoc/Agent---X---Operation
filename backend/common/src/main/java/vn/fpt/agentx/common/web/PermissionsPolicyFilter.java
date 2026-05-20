package vn.fpt.agentx.common.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Thêm header {@code Permissions-Policy} — Spring Security 6.3 chưa có builder cho
 * header này. Phase 9.5 (Spring Boot 3.4+) có thể bỏ filter này.
 *
 * Phục vụ giảm attack surface: disable mọi sensor browser API mà CMDB không cần
 * (camera, geolocation, microphone, etc.) — pen-test sẽ flag nếu thiếu.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 30)
public class PermissionsPolicyFilter extends OncePerRequestFilter {

    private static final String VALUE =
            "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), " +
            "microphone=(), payment=(), usb=(), interest-cohort=()";

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                     HttpServletResponse response,
                                     FilterChain filterChain) throws ServletException, IOException {
        response.setHeader("Permissions-Policy", VALUE);
        filterChain.doFilter(request, response);
    }
}
