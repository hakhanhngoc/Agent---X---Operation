package vn.fpt.agentx.auth.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import vn.fpt.agentx.auth.config.AppProperties;
import vn.fpt.agentx.auth.entity.PasswordHistory;
import vn.fpt.agentx.auth.repository.PasswordHistoryRepository;
import vn.fpt.agentx.common.exception.BusinessException;

import java.util.List;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class PasswordService {

    private static final Pattern UPPER = Pattern.compile("[A-Z]");
    private static final Pattern LOWER = Pattern.compile("[a-z]");
    private static final Pattern DIGIT = Pattern.compile("\\d");
    private static final Pattern SPECIAL = Pattern.compile("[^A-Za-z0-9]");

    private final AppProperties props;
    private final PasswordHistoryRepository historyRepo;
    private final BCryptPasswordEncoder encoder;

    public String hash(String plain) {
        return encoder.encode(plain);
    }

    public boolean matches(String plain, String hashed) {
        return encoder.matches(plain, hashed);
    }

    public void validatePolicy(String plain) {
        AppProperties.Password p = props.getPassword();
        if (plain == null || plain.length() < p.getMinLength()) {
            throw new BusinessException("validation.password.too_short", p.getMinLength());
        }
        if (p.isRequireUppercase() && !UPPER.matcher(plain).find()) {
            throw new BusinessException("validation.password.weak");
        }
        if (p.isRequireLowercase() && !LOWER.matcher(plain).find()) {
            throw new BusinessException("validation.password.weak");
        }
        if (p.isRequireDigit() && !DIGIT.matcher(plain).find()) {
            throw new BusinessException("validation.password.weak");
        }
        if (p.isRequireSpecial() && !SPECIAL.matcher(plain).find()) {
            throw new BusinessException("validation.password.weak");
        }
    }

    public void checkNotInHistory(Long userId, String plain) {
        int count = props.getPassword().getHistoryCount();
        if (count <= 0) return;
        List<PasswordHistory> recent = historyRepo.findRecentByUser(userId, PageRequest.of(0, count));
        for (PasswordHistory h : recent) {
            if (matches(plain, h.getPasswordHash())) {
                throw new BusinessException("validation.password.in_history", count);
            }
        }
    }

    public void saveToHistory(Long userId, String hash) {
        historyRepo.save(PasswordHistory.builder()
                .userId(userId)
                .passwordHash(hash)
                .build());
    }
}
