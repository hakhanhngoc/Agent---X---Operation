import { apiClient } from "./client";
import type { Dashboard, DashboardRequest } from "@/types/dashboardv2";

export const dashboardsV2Api = {
  list: async () => (await apiClient.get<Dashboard[]>("/dashboards")).data,

  getById: async (id: number) => (await apiClient.get<Dashboard>(`/dashboards/${id}`)).data,

  widgetData: async (widgetId: number) =>
    (await apiClient.get<unknown>(`/dashboards/widgets/${widgetId}/data`)).data,

  create: async (req: DashboardRequest) =>
    (await apiClient.post<Dashboard>("/dashboards", req)).data,

  update: async (id: number, req: DashboardRequest) =>
    (await apiClient.put<Dashboard>(`/dashboards/${id}`, req)).data,

  remove: async (id: number) => {
    await apiClient.delete(`/dashboards/${id}`);
  },
};
