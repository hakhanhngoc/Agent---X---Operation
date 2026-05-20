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
import vn.fpt.agentx.auth.service.MfaService;

import java.sql.PreparedStatement;
import java.util.List;

/**
 * Seed 8 database CIs đại diện cho 4 topology — phục vụ test/demo
 * <code>/agents/database</code> Health Check UI.
 *
 * Bật qua flag <code>app.demo-db-health.enabled=true</code>.
 * Idempotent: chỉ insert CI có code chưa tồn tại. User xóa thủ công qua UI,
 * seeder KHÔNG tự re-insert sau khi đã có (vì check theo code).
 *
 * Mật khẩu monitoring được encrypt qua {@link MfaService} (cùng pattern V12 SSH).
 */
@Component
@Order(210)  // sau DemoDataSeeder (200) để CI base có sẵn
@RequiredArgsConstructor
@Slf4j
public class DemoDbHealthSeeder implements CommandLineRunner {

    private final JdbcTemplate jdbc;
    private final DemoDbHealthSeederProperties props;
    private final MfaService mfaService;

    @Override
    @Transactional
    public void run(String... args) {
        if (!props.isEnabled()) {
            log.debug("DemoDbHealthSeeder disabled (set app.demo-db-health.enabled=true để bật)");
            return;
        }

        Long adminId = pickAdminId();

        // ── Encrypt password 1 lần dùng cho mọi CI ────────────────────────
        // Pilot dùng password chung "monitoring-pwd" — production set per-CI khác nhau.
        String encryptedPwd = mfaService.encryptSecret("monitoring-pwd");
        String pgEncryptedPwd = mfaService.encryptSecret("agentx_dev_pwd"); // cho PG real

        // ── 1) PG Standalone — real, points to local Postgres 5433 ────────
        seedDbCi("DB-LOCAL-PG-DEV", "Local Postgres Dev", "POSTGRESQL",
                "agentx", "127.0.0.1", 5433, adminId,
                "pg_standalone", null, null, 1,
                "agentx", pgEncryptedPwd, "DEV");

        // ── 2-4) PG Streaming Replication cluster — 3 nodes ──────────────
        seedDbCi("DB-CRM-PG-01", "CRM PostgreSQL Primary", "POSTGRESQL",
                "crm_db", "10.1.2.200", 5432, adminId,
                "pg_streaming_replication", "PROD-CRM-PG", "pg_primary", 3,
                "monitoring", encryptedPwd, "PROD");
        seedDbCi("DB-CRM-PG-02", "CRM PostgreSQL Sync Replica", "POSTGRESQL",
                "crm_db", "10.1.2.201", 5432, adminId,
                "pg_streaming_replication", "PROD-CRM-PG", "pg_replica_sync", 3,
                "monitoring", encryptedPwd, "PROD");
        seedDbCi("DB-CRM-PG-03", "CRM PostgreSQL Async Replica", "POSTGRESQL",
                "crm_db", "10.1.2.202", 5432, adminId,
                "pg_streaming_replication", "PROD-CRM-PG", "pg_replica_async", 3,
                "monitoring", encryptedPwd, "PROD");

        // ── 5-6) MySQL Master-Slave — 1 master + 1 slave ─────────────────
        seedDbCi("DB-VOUCHER-MYSQL-M", "Voucher MySQL Master", "MYSQL",
                "voucher_db", "10.1.2.400", 3306, adminId,
                "mysql_master_slave", "PROD-VOUCHER-MYSQL", "mysql_master", 2,
                "monitoring", encryptedPwd, "PROD");
        seedDbCi("DB-VOUCHER-MYSQL-S1", "Voucher MySQL Slave 01", "MYSQL",
                "voucher_db", "10.1.2.401", 3306, adminId,
                "mysql_master_slave", "PROD-VOUCHER-MYSQL", "mysql_slave", 2,
                "monitoring", encryptedPwd, "PROD");

        // ── 7) MariaDB Galera — 1 đại diện (cluster_name same dùng đủ) ──
        seedDbCi("DB-SMS-GALERA-01", "SMS Galera Node 01", "MARIADB",
                "sms_db", "10.1.2.300", 3306, adminId,
                "mariadb_galera", "PROD-SMS-GALERA", "galera_node", 3,
                "monitoring", encryptedPwd, "PROD");

        // ── 8) Oracle Data Guard ─────────────────────────────────────────
        seedDbCi("DB-CORE-ORACLE-DG", "Core Oracle Primary (DG)", "ORACLE",
                "CORE", "10.1.2.500", 1521, adminId,
                "oracle_dataguard", "PROD-CORE-ORACLE-DG", "dg_primary", 2,
                "monitoring", encryptedPwd, "PROD");

        log.info("DemoDbHealthSeeder done — 8 database CIs available for /agents/database demo");
    }

    /**
     * Insert ci + ci_database row. Skip nếu đã có code.
     */
    private void seedDbCi(
            String code, String name, String engine,
            String dbName, String host, int port, Long adminId,
            String topology, String clusterName, String roleInCluster, int expectedSize,
            String monitoringUser, String encryptedPassword, String environment) {
        Integer existing = jdbc.queryForObject(
                "SELECT COUNT(*) FROM ci WHERE code = ? AND deleted_at IS NULL",
                Integer.class, code);
        if (existing != null && existing > 0) {
            log.debug("DemoDbHealth: code {} đã tồn tại, skip", code);
            return;
        }

        // Insert ci base
        KeyHolder kh = new GeneratedKeyHolder();
        jdbc.update(conn -> {
            PreparedStatement ps = conn.prepareStatement("""
                    INSERT INTO ci(code, name, resource_type, status, environment, business_criticality,
                                   technical_owner_id, business_owner_id, vendor, extra_attributes,
                                   created_at, created_by, updated_at, updated_by, version)
                    VALUES (?, ?, 'DATABASE', 'IN_USE', ?, 'HIGH', ?, ?, 'Demo', '{}'::jsonb,
                            NOW(), ?, NOW(), ?, 0)
                    """, new String[]{"id"});
            ps.setString(1, code);
            ps.setString(2, name);
            ps.setString(3, environment);
            ps.setObject(4, adminId);
            ps.setObject(5, adminId);
            ps.setObject(6, adminId);
            ps.setObject(7, adminId);
            return ps;
        }, kh);
        Number ciId = kh.getKey();
        if (ciId == null) {
            log.warn("DemoDbHealth: insert ci {} không lấy được id, skip", code);
            return;
        }

        jdbc.update("""
                INSERT INTO ci_database(ci_id, db_name, engine, engine_version, host, port,
                                         is_encryption_at_rest, is_encryption_in_transit,
                                         db_monitoring_username, db_monitoring_password_encrypted,
                                         db_topology, db_cluster_name, db_role_in_cluster,
                                         db_expected_cluster_size)
                VALUES (?, ?, ?, ?, ?, ?, FALSE, FALSE,
                        ?, ?, ?, ?, ?, ?)
                """,
                ciId.longValue(), dbName, engine, "Latest", host, port,
                monitoringUser, encryptedPassword,
                topology, clusterName, roleInCluster, expectedSize);

        log.info("DemoDbHealth seeded: {} ({} · {})", code, engine, topology);
    }

    private Long pickAdminId() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM users WHERE username = 'admin' AND deleted_at IS NULL LIMIT 1",
                Long.class);
        if (ids.isEmpty()) {
            ids = jdbc.queryForList(
                    "SELECT id FROM users WHERE deleted_at IS NULL ORDER BY id LIMIT 1",
                    Long.class);
        }
        return ids.isEmpty() ? null : ids.get(0);
    }
}
