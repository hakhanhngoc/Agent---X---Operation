package vn.fpt.agentx.inventory.healthcheck;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import vn.fpt.agentx.inventory.entity.CiApplication;
import vn.fpt.agentx.inventory.entity.CiDatabase;
import vn.fpt.agentx.inventory.repository.CiApplicationRepository;
import vn.fpt.agentx.inventory.repository.CiDatabaseRepository;
import vn.fpt.agentx.inventory.service.CiServerService;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Match danh sách {@link DiscoveredApp} từ scan với CI có sẵn trong CMDB.
 *
 * <p>Sprint A: chỉ match cho kind = DATABASE theo cặp (engine, port) trên server
 * có host nằm trong identifier hosts của server scan. Sprint B sẽ mở rộng cho
 * non-DATABASE App (cần thêm install_path + port).
 *
 * <p>Engine detection mirror FE logic (NAME_TO_ENGINE) — match bằng substring
 * lowercase. Thứ tự quan trọng: MARIADB trước MYSQL, SQL_SERVER trước MYSQL/PG.
 *
 * <p>Default port fallback (khi scan miss port): bảng {@link #DEFAULT_PORTS}.
 */
@Service
@RequiredArgsConstructor
public class DiscoveryMatchService {

    private final CiServerService serverService;
    private final CiDatabaseRepository databaseRepo;
    private final CiApplicationRepository applicationRepo;

    private static final Map<String, Integer> DEFAULT_PORTS = Map.of(
            "POSTGRESQL", 5432,
            "MYSQL", 3306,
            "MARIADB", 3306,
            "ORACLE", 1521,
            "SQL_SERVER", 1433,
            "MONGODB", 27017,
            "REDIS", 6379
    );

    /** Một app input từ scan, chỉ lấy field cần cho match. */
    public record AppInput(
            String name,
            String kind,
            String serviceName,
            Integer port,
            String installPath,
            String containerName
    ) {}

    /** Kết quả match cho 1 app — null fields nghĩa là không match. */
    public record MatchResult(Long ciId, String ciType, String code, String name, String viewUrl) {
        public static final MatchResult EMPTY = new MatchResult(null, null, null, null, null);
    }

    /** Response wrapper — `matches` align với `apps` input theo index. */
    public record MatchResponse(List<MatchResult> matches) {}

    public MatchResponse match(Long serverId, List<AppInput> apps) {
        List<String> hosts = serverService.getServerHosts(serverId);
        List<MatchResult> results = new ArrayList<>(apps.size());
        for (AppInput app : apps) {
            results.add(matchOne(app, hosts));
        }
        return new MatchResponse(results);
    }

    private MatchResult matchOne(AppInput app, List<String> hosts) {
        if (app == null) return MatchResult.EMPTY;
        if (hosts.isEmpty()) return MatchResult.EMPTY;

        if ("DATABASE".equalsIgnoreCase(app.kind())) {
            return matchDatabase(app, hosts);
        }
        return matchApplication(app, hosts);
    }

    /** DB match: (engine detected, effective port, host ∈ server hosts). */
    private MatchResult matchDatabase(AppInput app, List<String> hosts) {
        String engine = detectEngine(app.name(), app.serviceName());
        if (engine == null) return MatchResult.EMPTY;

        Integer port = app.port() != null ? app.port() : DEFAULT_PORTS.get(engine);
        if (port == null) return MatchResult.EMPTY;

        List<CiDatabase> matches = databaseRepo.findMatchByEnginePortHost(
                engine, port, hosts, PageRequest.of(0, 1));
        if (matches.isEmpty()) return MatchResult.EMPTY;

        CiDatabase m = matches.get(0);
        return new MatchResult(
                m.getId(),
                "DATABASE",
                m.getCode(),
                m.getName(),
                "/inventory/databases/" + m.getId()
        );
    }

    /** Non-DATABASE App match: 4-key (host ∈ server hosts, port, installPath,
     *  containerName). Thiếu installPath → no match (false-positive risk của App
     *  match cao hơn DB). port + containerName nullable, dùng COALESCE
     *  để NULL=NULL match: container không expose port (vd cron alpine) khớp
     *  với CI có port=null cùng container_name. */
    private MatchResult matchApplication(AppInput app, List<String> hosts) {
        if (app.installPath() == null || app.installPath().isBlank()) return MatchResult.EMPTY;

        String containerName = (app.containerName() != null && !app.containerName().isBlank())
                ? app.containerName() : null;

        List<CiApplication> matches = applicationRepo.findMatchByHostPortInstallPathContainer(
                hosts, app.port(), app.installPath(), containerName, PageRequest.of(0, 1));
        if (matches.isEmpty()) return MatchResult.EMPTY;

        CiApplication m = matches.get(0);
        return new MatchResult(
                m.getId(),
                "APPLICATION",
                m.getCode(),
                m.getName(),
                "/inventory/applications/" + m.getId()
        );
    }

    /**
     * Detect engine từ name + service_name của discovered app. Mirror logic
     * NAME_TO_ENGINE trong DatabaseFormPage.tsx. Trả engine code khớp với enum
     * trong CiDatabaseRequest (ORACLE | MYSQL | MARIADB | POSTGRESQL | SQLITE |
     * SQL_SERVER | MONGODB | REDIS) hoặc null nếu không match.
     */
    static String detectEngine(String name, String serviceName) {
        String n = (name == null ? "" : name).toLowerCase(Locale.ROOT);
        String s = (serviceName == null ? "" : serviceName).toLowerCase(Locale.ROOT);
        String haystack = n + " " + s;

        if (haystack.contains("mariadb")) return "MARIADB";
        if (haystack.contains("mssql") || haystack.contains("sql server")
                || haystack.contains("sqlserver")) return "SQL_SERVER";
        if (haystack.contains("postgres")) return "POSTGRESQL";
        // MySQL phải check sau MariaDB và bằng word-boundary để tránh match "mysqlx"
        if (haystack.matches(".*\\bmysql.*")) return "MYSQL";
        if (haystack.contains("oracle")) return "ORACLE";
        if (haystack.contains("mongo")) return "MONGODB";
        if (haystack.contains("redis")) return "REDIS";
        if (haystack.contains("sqlite")) return "SQLITE";
        return null;
    }
}
