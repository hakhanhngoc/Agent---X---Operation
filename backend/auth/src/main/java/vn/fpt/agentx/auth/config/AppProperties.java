package vn.fpt.agentx.auth.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "app")
@Getter
@Setter
public class AppProperties {

    private String baseUrl = "http://localhost:8080";
    private Jwt jwt = new Jwt();
    private Password password = new Password();
    private Mfa mfa = new Mfa();
    private Account account = new Account();
    private ImportConfig importConfig = new ImportConfig();
    private Audit audit = new Audit();
    private AdminBootstrap admin = new AdminBootstrap();

    @Getter @Setter
    public static class Jwt {
        private String secret = "dev-only-secret-min-32-chars-required-for-hs256-signing-key";
        private int accessTtlMinutes = 15;
        private int refreshTtlDays = 7;
        private String issuer = "agentx";
    }

    @Getter @Setter
    public static class Password {
        private int minLength = 10;
        private boolean requireUppercase = true;
        private boolean requireLowercase = true;
        private boolean requireDigit = true;
        private boolean requireSpecial = true;
        private int historyCount = 5;
        private int expiryDays = 90;
        private int bcryptCost = 12;
    }

    @Getter @Setter
    public static class Mfa {
        private String issuer = "Agent-X";
        private List<String> requiredRoles = List.of("ADMIN");
        private String encryptionKey = "dev-only-32-byte-key-aes-gcm------";
    }

    @Getter @Setter
    public static class Account {
        private int maxFailedLogin = 5;
        private int lockoutDurationMinutes = 15;
    }

    @Getter @Setter
    public static class ImportConfig {
        private int maxRows = 10_000;
        private int maxFileSizeMb = 10;
    }

    @Getter @Setter
    public static class Audit {
        private int retentionMonths = 12;
    }

    @Getter @Setter
    public static class AdminBootstrap {
        private String bootstrapUsername = "admin";
        private String bootstrapEmail = "admin@agentx.local";
        private String bootstrapPassword = "ChangeMe@123";
    }
}
