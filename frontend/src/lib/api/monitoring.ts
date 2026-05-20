import { apiClient } from "./client";
import type {
  AutoMatchResult,
  CiHealth,
  CiMonitoringLink,
  MonitoringSource,
  MonitoringSourceRequest,
} from "@/types/monitoring";

export const monitoringApi = {
  sources: {
    list: async () =>
      (await apiClient.get<MonitoringSource[]>("/monitoring/sources")).data,
    getById: async (id: number) =>
      (await apiClient.get<MonitoringSource>(`/monitoring/sources/${id}`)).data,
    create: async (req: MonitoringSourceRequest) =>
      (await apiClient.post<MonitoringSource>("/monitoring/sources", req)).data,
    update: async (id: number, req: MonitoringSourceRequest) =>
      (await apiClient.put<MonitoringSource>(`/monitoring/sources/${id}`, req)).data,
    remove: async (id: number) => {
      await apiClient.delete(`/monitoring/sources/${id}`);
    },
    test: async (id: number) =>
      (await apiClient.post<{ ok: boolean }>(`/monitoring/sources/${id}/test`)).data,
    autoMatch: async (id: number) =>
      (await apiClient.post<AutoMatchResult>(`/monitoring/sources/${id}/auto-match`)).data,
  },

  ciHealth: async (ciId: number) =>
    (await apiClient.get<CiHealth>(`/monitoring/ci/${ciId}/health`)).data,

  ciLinks: async (ciId: number) =>
    (await apiClient.get<CiMonitoringLink[]>(`/monitoring/ci/${ciId}/links`)).data,

  link: async (ciId: number, sourceId: number, externalRef: string) =>
    (await apiClient.post<CiMonitoringLink>("/monitoring/links", { ciId, sourceId, externalRef })).data,

  unlink: async (linkId: number) => {
    await apiClient.delete(`/monitoring/links/${linkId}`);
  },
};
