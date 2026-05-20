package vn.fpt.agentx.api.seed;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * Smoke data cho UAT/demo. Chạy khi {@code app.demo-data.enabled=true} VÀ DB chỉ có user admin
 * (tức bảng ci rỗng). Idempotent: không seed lại nếu đã có CI.
 *
 * Run-after AdminBootstrap (Order = 200).
 */
@Component
@Order(200)
@RequiredArgsConstructor
@Slf4j
public class DemoDataSeeder implements CommandLineRunner {

    private final JdbcTemplate jdbc;
    private final DemoDataSeederProperties props;
    private final Random rnd = new Random(42L); // reproducible

    private static final String[] ENVS = {"PROD", "STAGING", "DEV", "TEST"};
    private static final String[] CRITS = {"CRITICAL", "HIGH", "MEDIUM", "LOW"};
    private static final String[] STATUSES = {"IN_USE", "IN_USE", "IN_USE", "MAINTENANCE", "PLANNED"};
    private static final String[] OS = {"Ubuntu 22.04", "RHEL 8.9", "Windows Server 2022", "Debian 12"};
    private static final String[] DB_ENGINES = {"PostgreSQL", "MySQL", "Oracle", "SQL Server", "MongoDB"};
    private static final String[] APP_RUNTIMES = {"Java 21", "Node 20", ".NET 8", "Python 3.12", "Go 1.22"};
    private static final String[] NET_VENDORS = {"Cisco", "Juniper", "Fortinet", "Palo Alto"};
    private static final String[] STORAGE_VENDORS = {"NetApp", "Dell EMC", "HPE", "Pure Storage"};

    @Override
    @Transactional
    public void run(String... args) {
        if (!props.isEnabled()) {
            log.debug("DemoDataSeeder disabled (set app.demo-data.enabled=true để bật)");
            return;
        }
        Integer ciCount = jdbc.queryForObject("SELECT COUNT(*) FROM ci", Integer.class);
        if (ciCount != null && ciCount > 0) {
            log.info("DemoDataSeeder skipped — already {} CIs present", ciCount);
            return;
        }
        log.info("DemoDataSeeder starting — generating sample CIs");

        // Tolerate missing admin: pick first non-deleted user, or null. Đảm bảo
        // demo seed không crash khi chạy trước AdminBootstrap (order vẫn được
        // giữ qua @Order, đây là defensive net).
        List<Long> adminCandidates = jdbc.queryForList(
                "SELECT id FROM users WHERE username = 'admin' AND deleted_at IS NULL LIMIT 1",
                Long.class);
        if (adminCandidates.isEmpty()) {
            adminCandidates = jdbc.queryForList(
                    "SELECT id FROM users WHERE deleted_at IS NULL ORDER BY id LIMIT 1",
                    Long.class);
        }
        Long adminId = adminCandidates.isEmpty() ? null : adminCandidates.get(0);

        List<Long> serverIds = new ArrayList<>();
        for (int i = 1; i <= props.getServers(); i++) {
            serverIds.add(seedServer(i, adminId));
        }
        List<Long> dbIds = new ArrayList<>();
        for (int i = 1; i <= props.getDatabases(); i++) {
            dbIds.add(seedDatabase(i, adminId));
        }
        List<Long> appIds = new ArrayList<>();
        for (int i = 1; i <= props.getApplications(); i++) {
            appIds.add(seedApplication(i, adminId));
        }
        for (int i = 1; i <= props.getNetworkDevices(); i++) {
            seedNetworkDevice(i, adminId);
        }
        for (int i = 1; i <= props.getStorage(); i++) {
            seedStorage(i, adminId);
        }
        for (int i = 1; i <= props.getSslCertificates(); i++) {
            seedSslCertificate(i, adminId);
        }

        // Relationships: app -> db, app -> server
        int rels = 0;
        for (Long appId : appIds) {
            if (!dbIds.isEmpty()) {
                seedRelationship(appId, dbIds.get(rnd.nextInt(dbIds.size())), "DEPENDS_ON", adminId);
                rels++;
            }
            if (!serverIds.isEmpty()) {
                seedRelationship(appId, serverIds.get(rnd.nextInt(serverIds.size())), "RUNS_ON", adminId);
                rels++;
            }
        }
        for (Long dbId : dbIds) {
            if (!serverIds.isEmpty()) {
                seedRelationship(dbId, serverIds.get(rnd.nextInt(serverIds.size())), "RUNS_ON", adminId);
                rels++;
            }
        }

        log.info("DemoDataSeeder done — {} servers, {} databases, {} apps, {} relationships",
                serverIds.size(), dbIds.size(), appIds.size(), rels);
    }

    private Long seedServer(int i, Long adminId) {
        Long ciId = insertCi("SRV-" + pad(i), "Demo Server " + i, "SERVER", adminId);
        jdbc.update("""
                INSERT INTO ci_server(ci_id, hostname, fqdn, ip_private, server_type, manufacturer,
                                       cpu_cores, ram_gb, disk_total_gb, disk_type, os_name, os_version,
                                       datacenter)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                ciId,
                "srv-" + pad(i),
                "srv-" + pad(i) + ".agentx.local",
                "10.0." + (i / 254) + "." + (i % 254),
                rnd.nextBoolean() ? "VM" : "PHYSICAL",
                rnd.nextBoolean() ? "Dell" : "HPE",
                pick(new Integer[]{4, 8, 16, 32}),
                pick(new Integer[]{16, 32, 64, 128}),
                pick(new Integer[]{500, 1000, 2000}),
                pick(new String[]{"SSD", "NVMe", "HDD"}),
                pickStr(OS),
                "Latest",
                "FPT-DC1"
        );
        return ciId;
    }

    private Long seedDatabase(int i, Long adminId) {
        Long ciId = insertCi("DB-" + pad(i), "Demo Database " + i, "DATABASE", adminId);
        String engine = pickStr(new String[]{"POSTGRESQL", "MYSQL", "ORACLE", "SQL_SERVER", "MONGODB"});
        jdbc.update("""
                INSERT INTO ci_database(ci_id, db_name, engine, engine_version, port, host,
                                         current_size_gb, is_encryption_at_rest, is_encryption_in_transit)
                VALUES (?, ?, ?, ?, ?, ?, ?, FALSE, FALSE)
                """,
                ciId,
                "db_demo_" + i,
                engine,
                "Latest",
                pick(new Integer[]{5432, 3306, 1521, 1433, 27017}),
                "db" + pad(i) + ".agentx.local",
                pick(new Integer[]{50, 100, 500, 1000})
        );
        return ciId;
    }

    private Long seedApplication(int i, Long adminId) {
        Long ciId = insertCi("APP-" + pad(i), "Demo Application " + i, "APPLICATION", adminId);
        jdbc.update("""
                INSERT INTO ci_application(ci_id, app_name, version, app_type, url, tech_stack)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                ciId,
                "demo-app-" + pad(i),
                "1." + i + ".0",
                pick(new String[]{"WEB", "MICROSERVICE", "BATCH_JOB"}),
                "https://app" + pad(i) + ".agentx.local",
                pickStr(APP_RUNTIMES)
        );
        return ciId;
    }

    private void seedNetworkDevice(int i, Long adminId) {
        // vendor được set vào ci.vendor qua insertCi("Demo Vendor"); ci_network_device không có cột vendor riêng
        Long ciId = insertCi("NET-" + pad(i), "Demo Network Device " + i, "NETWORK_DEVICE", adminId);
        jdbc.update("""
                INSERT INTO ci_network_device(ci_id, device_type, model, mgmt_ip, port_count, firmware_version)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                ciId,
                pick(new String[]{"SWITCH", "ROUTER", "FIREWALL", "LOAD_BALANCER"}),
                pickStr(NET_VENDORS) + " Model-" + i,
                "10.0.250." + i,
                pick(new Integer[]{24, 48, 96}),
                "v" + (15 + i % 5) + ".2"
        );
    }

    private void seedStorage(int i, Long adminId) {
        Long ciId = insertCi("STO-" + pad(i), "Demo Storage Array " + i, "STORAGE", adminId);
        int capacity = pick(new Integer[]{10, 50, 100, 500});
        int used = (int) Math.round(capacity * (0.1 + rnd.nextDouble() * 0.8)); // 10-90% usage
        jdbc.update("""
                INSERT INTO ci_storage(ci_id, storage_type, model, capacity_tb, used_tb, protocol, raid_level)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                ciId,
                pick(new String[]{"SAN", "NAS", "OBJECT", "DAS"}),
                "Array-" + i,
                capacity,
                used,
                pick(new String[]{"NFS", "iSCSI", "FC", "S3"}),
                pick(new String[]{"RAID5", "RAID6", "RAID10"})
        );
    }

    private void seedSslCertificate(int i, Long adminId) {
        Long ciId = insertCi("SSL-" + pad(i), "Demo SSL Cert " + i, "SSL_CERTIFICATE", adminId);
        LocalDate now = LocalDate.now();
        LocalDate expiry = now.plusDays(rnd.nextInt(720) - 60);  // có expiring + expired
        jdbc.update("""
                INSERT INTO ci_ssl_certificate(ci_id, common_name, issuer, valid_from, valid_to, key_algorithm, key_size, san_count)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                ciId,
                "app" + i + ".agentx.fpt.com.vn",
                pick(new String[]{"Let's Encrypt", "DigiCert", "Sectigo", "FPT Internal CA"}),
                now.minusYears(1),
                expiry,
                "RSA",
                pick(new Integer[]{2048, 4096}),
                rnd.nextInt(5)
        );
    }

    private Long insertCi(String code, String name, String resourceType, Long adminId) {
        KeyHolder kh = new GeneratedKeyHolder();
        jdbc.update(conn -> {
            // Postgres trả về toàn bộ row khi dùng RETURN_GENERATED_KEYS — chỉ định cột "id"
            PreparedStatement ps = conn.prepareStatement("""
                    INSERT INTO ci(code, name, resource_type, status, environment, business_criticality,
                                   technical_owner_id, business_owner_id, vendor, extra_attributes,
                                   created_at, created_by, updated_at, updated_by, version)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '{}'::jsonb, NOW(), ?, NOW(), ?, 0)
                    """, new String[]{"id"});
            ps.setString(1, code);
            ps.setString(2, name);
            ps.setString(3, resourceType);
            ps.setString(4, pickStr(STATUSES));
            ps.setString(5, pickStr(ENVS));
            ps.setString(6, pickStr(CRITS));
            ps.setObject(7, adminId);
            ps.setObject(8, adminId);
            ps.setString(9, "Demo Vendor");
            ps.setObject(10, adminId);
            ps.setObject(11, adminId);
            return ps;
        }, kh);
        Number key = kh.getKey();
        return key == null ? null : key.longValue();
    }

    private void seedRelationship(Long src, Long dst, String relType, Long adminId) {
        try {
            jdbc.update("""
                    INSERT INTO ci_relationship(source_ci_id, target_ci_id, relationship_type,
                                                  created_at, created_by)
                    VALUES (?, ?, ?, NOW(), ?)
                    ON CONFLICT DO NOTHING
                    """, src, dst, relType, adminId);
        } catch (Exception e) {
            log.debug("Relationship skip {} -> {}: {}", src, dst, e.getMessage());
        }
    }

    private static String pad(int i) {
        return String.format("%04d", i);
    }

    private <T> T pick(T[] arr) {
        return arr[rnd.nextInt(arr.length)];
    }

    private String pickStr(String[] arr) {
        return arr[rnd.nextInt(arr.length)];
    }
}
