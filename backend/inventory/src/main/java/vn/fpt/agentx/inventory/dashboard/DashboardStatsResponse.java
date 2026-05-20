package vn.fpt.agentx.inventory.dashboard;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Aggregated stats for the dashboard landing page. All counts exclude soft-deleted rows.
 *
 * - {@code totals}: {server: N, database: N, application: N, all: N}
 * - {@code byStatus}: {IN_USE: N, PLANNED: N, ...}
 * - {@code byEnvironment}: {PROD: N, STAGING: N, ...}
 * - {@code byCriticality}: {CRITICAL: N, HIGH: N, ...}
 * - {@code recentActivity}: latest 10 audit entries
 */
public record DashboardStatsResponse(
        Map<String, Long> totals,
        Map<String, Long> byStatus,
        Map<String, Long> byEnvironment,
        Map<String, Long> byCriticality,
        List<ActivityEntry> recentActivity
) {
    public record ActivityEntry(
            Instant occurredAt,
            String username,
            String action,
            String entityType,
            String entityId
    ) {}
}
