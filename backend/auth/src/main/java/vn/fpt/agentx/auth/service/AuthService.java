package vn.fpt.agentx.auth.service;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.config.AppProperties;
import vn.fpt.agentx.auth.dto.LoginResponse;
import vn.fpt.agentx.auth.dto.TokenPair;
import vn.fpt.agentx.auth.entity.AuthEventType;
import vn.fpt.agentx.auth.entity.RefreshToken;
import vn.fpt.agentx.auth.entity.Role;
import vn.fpt.agentx.auth.entity.User;
import vn.fpt.agentx.auth.entity.UserStatus;
import vn.fpt.agentx.auth.repository.RefreshTokenRepository;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.common.exception.UnauthorizedException;

import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private final UserRepository userRepo;
    private final RefreshTokenRepository refreshRepo;
    private final PasswordService passwordService;
    private final MfaService mfaService;
    private final MfaChallengeStore mfaChallengeStore;
    private final JwtService jwtService;
    private final AuthAuditService auditService;
    private final AppProperties props;

    @Transactional
    public LoginResponse login(String username, String rawPassword, HttpServletRequest request) {
        User user = userRepo.findByUsernameIgnoreCaseAndDeletedAtIsNull(username)
                .orElseThrow(() -> {
                    auditService.log(AuthEventType.LOGIN_FAIL, null, username, "user_not_found", request);
                    return new UnauthorizedException("auth.error.invalid_credentials");
                });

        if (user.getStatus() == UserStatus.DISABLED) {
            auditService.log(AuthEventType.LOGIN_FAIL, user.getId(), username, "account_disabled", request);
            throw new UnauthorizedException("auth.error.account_disabled");
        }

        if (user.isLocked()) {
            auditService.log(AuthEventType.LOGIN_FAIL, user.getId(), username, "account_locked", request);
            throw new UnauthorizedException("auth.error.account_locked");
        }

        if (!passwordService.matches(rawPassword, user.getPasswordHash())) {
            handleFailedLogin(user, username, "bad_password", request);
            throw new UnauthorizedException("auth.error.invalid_credentials");
        }

        userRepo.resetFailedLogin(user.getId());

        if (user.isMfaEnabled()) {
            String challenge = mfaChallengeStore.issue(user.getId());
            return LoginResponse.mfaRequired(challenge);
        }

        return completeLogin(user, request);
    }

    @Transactional
    public LoginResponse verifyMfa(String challengeToken, String otpCode, HttpServletRequest request) {
        Long userId = mfaChallengeStore.peek(challengeToken);
        if (userId == null) {
            // Unknown, expired or already-consumed challenge — refuse without revealing which.
            throw new UnauthorizedException("auth.error.mfa_invalid");
        }
        User user = userRepo.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> new UnauthorizedException("auth.error.invalid_credentials"));

        if (!user.isMfaEnabled() || user.getMfaSecretEncrypted() == null) {
            throw new UnauthorizedException("auth.error.invalid_credentials");
        }

        String secret = mfaService.decryptSecret(user.getMfaSecretEncrypted());
        if (!mfaService.verifyCode(secret, otpCode)) {
            auditService.log(AuthEventType.MFA_FAIL, user.getId(), user.getUsername(), "invalid_code", request);
            throw new UnauthorizedException("auth.error.mfa_invalid");
        }

        mfaChallengeStore.consume(challengeToken);
        auditService.log(AuthEventType.MFA_SUCCESS, user.getId(), user.getUsername(), null, request);
        return completeLogin(user, request);
    }

    @Transactional
    public LoginResponse refresh(String refreshTokenRaw, HttpServletRequest request) {
        String hash = sha256(refreshTokenRaw);
        RefreshToken existing = refreshRepo.findByTokenHash(hash)
                .orElseThrow(() -> new UnauthorizedException("auth.error.token_expired"));

        if (!existing.isActive()) {
            throw new UnauthorizedException("auth.error.token_expired");
        }

        User user = userRepo.findByIdAndDeletedAtIsNull(existing.getUserId())
                .orElseThrow(() -> new UnauthorizedException("auth.error.invalid_credentials"));

        if (!user.isActive()) {
            throw new UnauthorizedException("auth.error.account_disabled");
        }

        // Rotate: revoke old, issue new
        refreshRepo.revokeByHash(hash, Instant.now());
        auditService.log(AuthEventType.TOKEN_REFRESH, user.getId(), user.getUsername(), null, request);
        return completeLogin(user, request);
    }

    @Transactional
    public void logout(Long userId, String refreshTokenRaw, HttpServletRequest request) {
        if (refreshTokenRaw != null) {
            String hash = sha256(refreshTokenRaw);
            refreshRepo.revokeByHash(hash, Instant.now());
        }
        auditService.log(AuthEventType.LOGOUT, userId, null, null, request);
    }

    private LoginResponse completeLogin(User user, HttpServletRequest request) {
        Set<String> roleCodes = user.getRoles().stream().map(Role::getCode).collect(Collectors.toSet());
        Set<String> permissions = user.getRoles().stream()
                .flatMap(r -> r.getPermissions().stream())
                .map(p -> p.getCode())
                .collect(Collectors.toSet());

        String access = jwtService.issueAccessToken(user, roleCodes, permissions);
        TokenPair tokens = issueRefreshToken(user, request, access);
        userRepo.updateLastLogin(user.getId(), Instant.now());
        auditService.log(AuthEventType.LOGIN_SUCCESS, user.getId(), user.getUsername(), null, request);

        boolean mustChangePassword = user.getPasswordChangedAt() == null
                || passwordExpired(user.getPasswordChangedAt());

        return LoginResponse.authenticated(tokens, roleCodes, permissions, mustChangePassword);
    }

    private TokenPair issueRefreshToken(User user, HttpServletRequest request, String accessToken) {
        String raw = UUID.randomUUID().toString() + "-" + UUID.randomUUID().toString();
        String hash = sha256(raw);
        Instant expires = Instant.now().plus(props.getJwt().getRefreshTtlDays(), ChronoUnit.DAYS);

        RefreshToken rt = RefreshToken.builder()
                .userId(user.getId())
                .tokenHash(hash)
                .expiresAt(expires)
                .userAgent(request == null ? null : truncate(request.getHeader("User-Agent"), 512))
                .ipAddress(request == null ? null : extractIp(request))
                .createdAt(Instant.now())
                .build();
        refreshRepo.save(rt);

        return new TokenPair(accessToken, raw, jwtService.accessExpiry(), expires);
    }

    private void handleFailedLogin(User user, String username, String reason, HttpServletRequest request) {
        userRepo.incrementFailedLogin(user.getId());
        int max = props.getAccount().getMaxFailedLogin();
        int now = user.getFailedLoginCount() + 1;
        if (now >= max) {
            Instant lockedUntil = Instant.now().plus(props.getAccount().getLockoutDurationMinutes(), ChronoUnit.MINUTES);
            userRepo.updateStatus(user.getId(), UserStatus.LOCKED, lockedUntil);
            auditService.log(AuthEventType.ACCOUNT_LOCKED, user.getId(), username, "max_failed_login", request);
        }
        auditService.log(AuthEventType.LOGIN_FAIL, user.getId(), username, reason, request);
    }

    private boolean passwordExpired(Instant changedAt) {
        int days = props.getPassword().getExpiryDays();
        if (days <= 0) return false;
        return changedAt.plus(days, ChronoUnit.DAYS).isBefore(Instant.now());
    }

    public static String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(input.getBytes()));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String extractIp(HttpServletRequest req) {
        String forwarded = req.getHeader("X-Forwarded-For");
        return forwarded != null && !forwarded.isBlank() ? forwarded.split(",")[0].trim() : req.getRemoteAddr();
    }

    private static String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }

    public Optional<User> findActiveById(Long userId) {
        return userRepo.findByIdAndDeletedAtIsNull(userId);
    }
}
