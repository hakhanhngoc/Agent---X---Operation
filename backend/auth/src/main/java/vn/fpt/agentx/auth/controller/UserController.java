package vn.fpt.agentx.auth.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.auth.dto.AdminResetPasswordRequest;
import vn.fpt.agentx.auth.dto.UserCreateRequest;
import vn.fpt.agentx.auth.dto.UserResponse;
import vn.fpt.agentx.auth.dto.UserStatusUpdateRequest;
import vn.fpt.agentx.auth.dto.UserUpdateRequest;
import vn.fpt.agentx.auth.service.UserService;
import vn.fpt.agentx.common.dto.PageResponse;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    @GetMapping
    @PreAuthorize("hasAuthority('user.read') or hasRole('ADMIN')")
    public PageResponse<UserResponse> list(@RequestParam(required = false) String q, Pageable pageable) {
        return PageResponse.from(userService.search(q, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('user.read') or hasRole('ADMIN')")
    public UserResponse get(@PathVariable Long id) {
        return userService.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('user.manage') or hasRole('ADMIN')")
    public ResponseEntity<UserResponse> create(@Valid @RequestBody UserCreateRequest req) {
        return ResponseEntity.status(201).body(userService.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('user.manage') or hasRole('ADMIN')")
    public UserResponse update(@PathVariable Long id, @Valid @RequestBody UserUpdateRequest req) {
        return userService.update(id, req);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('user.manage') or hasRole('ADMIN')")
    public ResponseEntity<Void> updateStatus(@PathVariable Long id,
                                             @Valid @RequestBody UserStatusUpdateRequest req) {
        userService.setStatus(id, req.status(), req.lockedUntil());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('user.manage') or hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        userService.softDelete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/reset-password")
    @PreAuthorize("hasAuthority('user.manage') or hasRole('ADMIN')")
    public ResponseEntity<Void> resetPassword(@PathVariable Long id,
                                              @Valid @RequestBody AdminResetPasswordRequest req) {
        userService.resetPassword(id, req.newPassword(), req.forcePasswordChange());
        return ResponseEntity.noContent().build();
    }
}
