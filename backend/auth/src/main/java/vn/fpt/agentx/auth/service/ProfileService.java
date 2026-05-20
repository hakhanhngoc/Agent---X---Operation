package vn.fpt.agentx.auth.service;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.dto.MfaEnrollResponse;
import vn.fpt.agentx.auth.entity.AuthEventType;
import vn.fpt.agentx.auth.entity.User;
import vn.fpt.agentx.auth.repository.RefreshTokenRepository;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.common.exception.UnauthorizedException;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class ProfileService {

    private final UserRepository userRepo;
    private final RefreshTokenRepository refreshRepo;
    private final PasswordService passwordService;
    private final MfaService mfaService;
    private final AuthAuditService auditService;

    @Transactional
    public void changePassword(Long userId, String oldPassword, String newPassword, HttpServletRequest request) {
        User user = userRepo.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", userId));

        if (!passwordService.matches(oldPassword, user.getPasswordHash())) {
            throw new UnauthorizedException("auth.error.invalid_credentials");
        }
        passwordService.validatePolicy(newPassword);
        passwordService.checkNotInHistory(userId, newPassword);

        String newHash = passwordService.hash(newPassword);
        user.setPasswordHash(newHash);
        user.setPasswordChangedAt(Instant.now());
        userRepo.save(user);
        passwordService.saveToHistory(userId, newHash);

        // Revoke all sessions except current (caller will retain access token until expiry)
        refreshRepo.revokeAllForUser(userId, Instant.now());

        auditService.log(AuthEventType.PASSWORD_CHANGE, userId, user.getUsername(), null, request);
    }

    @Transactional
    public MfaEnrollResponse beginMfaEnrollment(Long userId) {
        User user = userRepo.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", userId));

        if (user.isMfaEnabled()) {
            throw new BusinessException("auth.error.mfa_already_enabled");
        }

        String secret = mfaService.generateSecret();
        // Store encrypted secret temporarily; user must verify with OTP to activate
        user.setMfaSecretEncrypted(mfaService.encryptSecret(secret));
        user.setMfaEnabled(false);
        userRepo.save(user);

        return new MfaEnrollResponse(
                secret,
                mfaService.buildOtpAuthUri(user.getUsername(), secret),
                mfaService.buildQrImageBase64(user.getUsername(), secret)
        );
    }

    @Transactional
    public void confirmMfaEnrollment(Long userId, String otpCode) {
        User user = userRepo.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", userId));

        if (user.getMfaSecretEncrypted() == null) {
            throw new BusinessException("auth.error.mfa_not_enrolled");
        }

        String secret = mfaService.decryptSecret(user.getMfaSecretEncrypted());
        if (!mfaService.verifyCode(secret, otpCode)) {
            throw new UnauthorizedException("auth.error.mfa_invalid");
        }

        user.setMfaEnabled(true);
        userRepo.save(user);
    }

    @Transactional
    public void disableMfa(Long userId, String currentPassword, String otpCode) {
        User user = userRepo.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", userId));

        if (!user.isMfaEnabled()) {
            return;
        }
        if (!passwordService.matches(currentPassword, user.getPasswordHash())) {
            throw new UnauthorizedException("auth.error.invalid_credentials");
        }
        String secret = mfaService.decryptSecret(user.getMfaSecretEncrypted());
        if (!mfaService.verifyCode(secret, otpCode)) {
            throw new UnauthorizedException("auth.error.mfa_invalid");
        }

        user.setMfaEnabled(false);
        user.setMfaSecretEncrypted(null);
        userRepo.save(user);
    }

    @Transactional
    public void updateLanguagePref(Long userId, String lang) {
        User user = userRepo.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", userId));
        user.setLanguagePref(lang);
        userRepo.save(user);
    }
}
