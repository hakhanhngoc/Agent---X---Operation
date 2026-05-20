package vn.fpt.agentx.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.fpt.agentx.auth.dto.LoginRequest;
import vn.fpt.agentx.auth.dto.LoginResponse;
import vn.fpt.agentx.auth.dto.LogoutRequest;
import vn.fpt.agentx.auth.dto.MfaVerifyRequest;
import vn.fpt.agentx.auth.dto.RefreshRequest;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.auth.service.AuthService;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest req, HttpServletRequest http) {
        return ResponseEntity.ok(authService.login(req.username(), req.password(), http));
    }

    @PostMapping("/mfa/verify")
    public ResponseEntity<LoginResponse> verifyMfa(@Valid @RequestBody MfaVerifyRequest req, HttpServletRequest http) {
        return ResponseEntity.ok(authService.verifyMfa(req.challengeToken(), req.otpCode(), http));
    }

    @PostMapping("/refresh")
    public ResponseEntity<LoginResponse> refresh(@Valid @RequestBody RefreshRequest req, HttpServletRequest http) {
        return ResponseEntity.ok(authService.refresh(req.refreshToken(), http));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestBody(required = false) LogoutRequest req, HttpServletRequest http) {
        Long userId = SecurityUtils.currentUserId();
        String token = req == null ? null : req.refreshToken();
        authService.logout(userId, token, http);
        return ResponseEntity.noContent().build();
    }
}
