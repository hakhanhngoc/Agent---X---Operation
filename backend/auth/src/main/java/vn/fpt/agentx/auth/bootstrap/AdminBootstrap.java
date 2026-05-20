package vn.fpt.agentx.auth.bootstrap;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.config.AppProperties;
import vn.fpt.agentx.auth.entity.Role;
import vn.fpt.agentx.auth.entity.User;
import vn.fpt.agentx.auth.entity.UserStatus;
import vn.fpt.agentx.auth.repository.RoleRepository;
import vn.fpt.agentx.auth.repository.UserRepository;
import vn.fpt.agentx.auth.service.PasswordService;

import java.util.Set;

@Component
@org.springframework.core.annotation.Order(50)
@RequiredArgsConstructor
@Slf4j
public class AdminBootstrap implements CommandLineRunner {

    private final UserRepository userRepo;
    private final RoleRepository roleRepo;
    private final PasswordService passwordService;
    private final AppProperties props;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepo.countByDeletedAtIsNull() > 0) {
            log.debug("AdminBootstrap skipped — users already exist");
            return;
        }

        AppProperties.AdminBootstrap b = props.getAdmin();
        Role admin = roleRepo.findByCode("ADMIN")
                .orElseThrow(() -> new IllegalStateException("ADMIN role missing — Flyway seed not applied?"));

        String hashed = passwordService.hash(b.getBootstrapPassword());
        User user = User.builder()
                .username(b.getBootstrapUsername())
                .email(b.getBootstrapEmail())
                .fullName("System Administrator")
                .passwordHash(hashed)
                .passwordChangedAt(null) // force change on first login
                .status(UserStatus.ACTIVE)
                .languagePref("vi")
                .roles(Set.of(admin))
                .build();
        User saved = userRepo.save(user);
        passwordService.saveToHistory(saved.getId(), hashed);

        log.warn("====================================================================");
        log.warn("AdminBootstrap created initial admin user:");
        log.warn("  username: {}", b.getBootstrapUsername());
        log.warn("  email:    {}", b.getBootstrapEmail());
        log.warn("  password: {}  ← ĐỔI NGAY sau khi đăng nhập lần đầu", b.getBootstrapPassword());
        log.warn("====================================================================");
    }
}
