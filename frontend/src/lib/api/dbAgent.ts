/**
 * Database Health Check Agent client — gọi qua Vite proxy `/agent-db-api`.
 *
 * Production: BE chuyển tiếp qua nginx hoặc gọi trực tiếp Python service.
 */

import axios from "axios";
import type {
  DbCheckResponse,
  DbHistorySummary,
  DatabaseClusterHealthReport,
} from "@/types/dbAgent";

const BASE = "/agent-db-api";

const client = axios.create({
  baseURL: BASE,
  timeout: 180_000,
});

export const dbAgentApi = {
  health: async () => {
    const { data } = await client.get<{ status: string; history_count: number }>(
      "/healthz"
    );
    return data;
  },

  listHistory: async (limit = 20) => {
    const { data } = await client.get<DbHistorySummary[]>("/history", {
      params: { limit },
    });
    return data;
  },

  getHistoryItem: async (id: string) => {
    const { data } = await client.get<DatabaseClusterHealthReport>(
      `/history/${id}`
    );
    return data;
  },

  deleteHistoryItem: async (id: string) => {
    const { data } = await client.delete<{ deleted: string }>(`/history/${id}`);
    return data;
  },

  // Direct check (session memory only — BE pattern preferred cho CMDB-driven check)
  check: async (input: unknown) => {
    const { data } = await client.post<DbCheckResponse>("/check", input);
    return data;
  },
};
