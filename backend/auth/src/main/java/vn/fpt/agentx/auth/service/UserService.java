package vn.fpt.agentx.auth.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import vn.fpt.agentx.auth.dto.UserCreateRequest;
import vn.fpt.agentx.auth.dto.UserResponse;
import vn.fpt.agentx.auth.dto.UserUpdateRequest;
import vn.fpt.agentx.auth.entity.Role;
import vn.fpt.agentx.auth.entity.User;
import vn.fpt.agentx.auth.entity.UserStatus;
import vn.fpt.agentx.auth.repository.RoleRepository;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepo;
    private final RoleRepository roleRepo;
    private final PasswordService passwordService;

    @Transactional(readOnly = true)
    public Page<UserResponse> search(String query, Pageable pageable) {
        Page<User> page = StringUtils.hasText(query)
                ? userRepo.search(query, pageable)
                : userRepo.findByDeletedAtIsNull(pageable);
        return page.map(UserResponse::from);
    }

    @Transactional(readOnly = true)
    public UserResponse getById(Long id) {
        return userRepo.findByIdAndDeletedAtIsNull(id)
                .map(UserResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", id));
    }

    @Transactional
    public UserResponse create(UserCreateRequest req) {
        if (userRepo.existsByUsernameIgnoreCase(req.username())) {
            throw new DuplicateResourceException("validation.field.unique", "username");
        }
        if (userRepo.existsByEmailIgnoreCase(req.email())) {
            throw new DuplicateResourceException("validation.field.unique", "email");
        }
        passwordService.validatePolicy(req.password());

        Set<Role> roles = resolveRoles(req.roleCodes());

        User user = User.builder()
                .username(req.username())
                .email(req.email())
                .fullName(req.fullName())
                .passwordHash(passwordService.hash(req.password()))
                .passwordChangedAt(req.forcePasswordChange() ? null : Instant.now())
                .status(UserStatus.ACTIVE)
                .languagePref(req.languagePref() == null ? "vi" : req.languagePref())
                .roles(roles)
                .build();

        User saved = userRepo.save(user);
        passwordService.saveToHistory(saved.getId(), saved.getPasswordHash());
        return UserResponse.from(saved);
    }

    @Transactional
    public UserResponse update(Long id, UserUpdateRequest req) {
        User user = userRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", id));

        if (req.fullName() != null) user.setFullName(req.fullName());
        if (req.languagePref() != null) user.setLanguagePref(req.languagePref());
        if (req.email() != null && !req.email().equalsIgnoreCase(user.getEmail())) {
            if (userRepo.existsByEmailIgnoreCase(req.email())) {
                throw new DuplicateResourceException("validation.field.unique", "email");
            }
            user.setEmail(req.email());
        }
        if (req.roleCodes() != null) {
            user.setRoles(resolveRoles(req.roleCodes()));
        }
        return UserResponse.from(userRepo.save(user));
    }

    @Transactional
    public void softDelete(Long id) {
        User user = userRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", id));
        user.setDeletedAt(Instant.now());
        user.setStatus(UserStatus.DISABLED);
        userRepo.save(user);
    }

    @Transactional
    public void setStatus(Long id, UserStatus status, Instant lockedUntil) {
        userRepo.updateStatus(id, status, lockedUntil);
    }

    @Transactional
    public void resetPassword(Long id, String newPassword, boolean forceChange) {
        User user = userRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("user", id));
        passwordService.validatePolicy(newPassword);
        String hash = passwordService.hash(newPassword);
        user.setPasswordHash(hash);
        user.setPasswordChangedAt(forceChange ? null : Instant.now());
        user.setFailedLoginCount(0);
        user.setLockedUntil(null);
        userRepo.save(user);
        passwordService.saveToHistory(user.getId(), hash);
    }

    private Set<Role> resolveRoles(Set<String> roleCodes) {
        if (roleCodes == null || roleCodes.isEmpty()) {
            return new HashSet<>();
        }
        List<Role> found = roleRepo.findByCodeIn(roleCodes);
        if (found.size() != roleCodes.size()) {
            throw new ResourceNotFoundException("error.not_found.role");
        }
        return new HashSet<>(found);
    }
}
