import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type { ReportRun, ReportTemplate } from "@/types/report";

export const reportsApi = {
  templates: async () => (await apiClient.get<ReportTemplate[]>("/reports/templates")).data,

  list: async (page = 0, size = 25) =>
    (await apiClient.get<PageResponse<ReportRun>>(`/reports?page=${page}&size=${size}`)).data,

  run: async (templateCode: string, parameters: Record<string, unknown> = {}) =>
    (await apiClient.post<ReportRun>(`/reports/run/${templateCode}`, parameters)).data,

  get: async (id: number) => (await apiClient.get<ReportRun>(`/reports/${id}`)).data,

  download: async (id: number) => {
    const resp = await apiClient.get<Blob>(`/reports/${id}/download`, { responseType: "blob" });
    return resp.data;
  },
};
