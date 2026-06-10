// BE-proxied client cho Kafka Health Agent (Python service :8004).

import { apiClient } from "./client";
import type {
  KafkaAgentServiceHealth,
  KafkaCheckResponse,
  KafkaHealthReport,
  KafkaHistoryItem,
} from "@/types/kafkaAgent";

const BASE = "/agents/kafka";

export const kafkaAgentApi = {
  serviceHealth: async (): Promise<KafkaAgentServiceHealth> => {
    const { data } = await apiClient.get<KafkaAgentServiceHealth>(`${BASE}/health`);
    return data;
  },

  runCheck: async (ciId: number): Promise<KafkaCheckResponse> => {
    const { data } = await apiClient.post<KafkaCheckResponse>(
      `${BASE}/ci/${ciId}/check`,
      undefined,
      { timeout: 120_000 }, // Kafka có thể chậm hơn (multi-broker)
    );
    return data;
  },

  history: async (limit = 50): Promise<KafkaHistoryItem[]> => {
    const { data } = await apiClient.get<KafkaHistoryItem[]>(`${BASE}/history?limit=${limit}`);
    return data;
  },

  getHistoryItem: async (id: string): Promise<KafkaHealthReport> => {
    const { data } = await apiClient.get<KafkaHealthReport>(`${BASE}/history/${id}`);
    return data;
  },

  deleteHistoryItem: async (id: string): Promise<void> => {
    await apiClient.delete(`${BASE}/history/${id}`);
  },
};
