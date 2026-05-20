package vn.fpt.agentx.auth.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;
import vn.fpt.agentx.auth.service.JwtService;
import vn.fpt.agentx.common.context.RequestContext;

import java.io.IOException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Component
@RequiredArgsConstructor
@Slf4j
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String HEADER = "Authorization";
    private static final String PREFIX = "Bearer ";

    private final JwtService jwtService;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader(HEADER);
        if (header == null || !header.startsWith(PREFIX)) {
            chain.doFilter(request, response);
            return;
        }

        String token = header.substring(PREFIX.length());
        try {
            Claims claims = jwtService.parse(token);
            Long userId = Long.parseLong(claims.getSubject());
            String username = claims.get("username", String.class);
            Set<String> roles = toStringSet(claims.get("roles"));
            Set<String> permissions = toStringSet(claims.get("permissions"));

            AppUserDetails principal = new AppUserDetails(userId, username, roles, permissions);
            UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                    principal, null, principal.getAuthorities());
            auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
            SecurityContextHolder.getContext().setAuthentication(auth);
            RequestContext.setUser(userId, username);
        } catch (JwtException ex) {
            log.debug("JWT validation failed: {}", ex.getMessage());
            SecurityContextHolder.clearContext();
        } catch (Exception ex) {
            log.warn("Unexpected error parsing JWT", ex);
            SecurityContextHolder.clearContext();
        }
        chain.doFilter(request, response);
    }

    @SuppressWarnings("unchecked")
    private static Set<String> toStringSet(Object claim) {
        if (claim == null) return Set.of();
        if (claim instanceof List<?> list) return new HashSet<>((List<String>) list);
        if (claim instanceof Set<?> set) return new HashSet<>((Set<String>) set);
        if (claim instanceof String s && StringUtils.hasText(s)) return Set.of(s);
        return Set.of();
    }
}
