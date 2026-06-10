// BE-proxied client cho Redis Health Agent (Python service :8005).

import { apiClient } from "./client";
import type {
  RedisAgentServiceHealth,
  RedisCheckResponse,
  RedisHealthReport,
  RedisHistoryItem,
} from "@/types/redisAgent";

const BASE = "/agents/redis";

export const redisAgentApi = {
  serviceHealth: async (): Promise<RedisAgentServiceHealth> => {
    const { data } = await apiClient.get<RedisAgentServiceHealth>(`${BASE}/health`);
    return data;
  },

  runCheck: async (ciId: number): Promise<RedisCheckResponse> => {
    const { data } = await apiClient.post<RedisCheckResponse>(
      `${BASE}/ci/${ciId}/check`,
      undefined,
      { timeout: 60_000 },
    );
    return data;
  },

  history: async (limit = 50): Promise<RedisHistoryItem[]> => {
    const { data } = await apiClient.get<RedisHistoryItem[]>(`${BASE}/history?limit=${limit}`);
    return data;
  },

  getHistoryItem: async (id: string): Promise<RedisHealthReport> => {
    const { data } = await apiClient.get<RedisHealthReport>(`${BASE}/history/${id}`);
    return data;
  },

  deleteHistoryItem: async (id: string): Promise<void> => {
    await apiClient.delete(`${BASE}/history/${id}`);
  },
};
