package vn.fpt.agentx.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.auth.dto.LanguagePrefRequest;
import vn.fpt.agentx.auth.dto.MfaConfirmRequest;
import vn.fpt.agentx.auth.dto.MfaDisableRequest;
import vn.fpt.agentx.auth.dto.MfaEnrollResponse;
import vn.fpt.agentx.auth.dto.PasswordChangeRequest;
import vn.fpt.agentx.auth.dto.UserResponse;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.auth.service.ProfileService;
import vn.fpt.agentx.auth.service.UserService;

@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class ProfileController {

    private final ProfileService profileService;
    private final UserService userService;

    @GetMapping
    public UserResponse getMyProfile() {
        return userService.getById(SecurityUtils.currentUserId());
    }

    @PostMapping("/password")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody PasswordChangeRequest req,
                                               HttpServletRequest http) {
        profileService.changePassword(SecurityUtils.currentUserId(),
                req.oldPassword(), req.newPassword(), http);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/mfa/begin")
    public MfaEnrollResponse beginMfa() {
        return profileService.beginMfaEnrollment(SecurityUtils.currentUserId());
    }

    @PostMapping("/mfa/confirm")
    public ResponseEntity<Void> confirmMfa(@Valid @RequestBody MfaConfirmRequest req) {
        profileService.confirmMfaEnrollment(SecurityUtils.currentUserId(), req.otpCode());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/mfa/disable")
    public ResponseEntity<Void> disableMfa(@Valid @RequestBody MfaDisableRequest req) {
        profileService.disableMfa(SecurityUtils.currentUserId(), req.password(), req.otpCode());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/language")
    public ResponseEntity<Void> updateLanguage(@Valid @RequestBody LanguagePrefRequest req) {
        profileService.updateLanguagePref(SecurityUtils.currentUserId(), req.language());
        return ResponseEntity.noContent().build();
    }
}
