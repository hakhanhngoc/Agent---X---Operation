import { apiClient } from "./client";

export interface ActivityEntry {
  occurredAt: string;
  username: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
}

export interface DashboardStats {
  totals: Record<string, number>;
  byStatus: Record<string, number>;
  byEnvironment: Record<string, number>;
  byCriticality: Record<string, number>;
  recentActivity: ActivityEntry[];
}

export const dashboardApi = {
  stats: async () => {
    const { data } = await apiClient.get<DashboardStats>("/dashboard/stats");
    return data;
  },
};
