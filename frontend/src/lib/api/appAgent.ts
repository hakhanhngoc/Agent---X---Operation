// BE-proxied client cho Application Health Agent.
// BE forwards tới Python service ở :8003.

import { apiClient } from "./client";
import type {
  AppAgentServiceHealth,
  AppCheckResponse,
  AppHistoryItem,
  ApplicationHealthReport,
} from "@/types/appAgent";

const BASE = "/agents/application";

export const appAgentApi = {
  serviceHealth: async (): Promise<AppAgentServiceHealth> => {
    const { data } = await apiClient.get<AppAgentServiceHealth>(`${BASE}/health`);
    return data;
  },

  runCheck: async (ciId: number): Promise<AppCheckResponse> => {
    const { data } = await apiClient.post<AppCheckResponse>(
      `${BASE}/ci/${ciId}/check`,
      undefined,
      { timeout: 60_000 }
    );
    return data;
  },

  history: async (limit = 50): Promise<AppHistoryItem[]> => {
    const { data } = await apiClient.get<AppHistoryItem[]>(`${BASE}/history?limit=${limit}`);
    return data;
  },

  getHistoryItem: async (id: string): Promise<ApplicationHealthReport> => {
    const { data } = await apiClient.get<ApplicationHealthReport>(`${BASE}/history/${id}`);
    return data;
  },

  deleteHistoryItem: async (id: string): Promise<void> => {
    await apiClient.delete(`${BASE}/history/${id}`);
  },
};
