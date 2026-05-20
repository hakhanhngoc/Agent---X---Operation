import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type { Runbook, RunbookRequest } from "@/types/runbook";

export const runbooksApi = {
  list: async (q?: string, resourceType?: string, page = 0, size = 50) => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("size", String(size));
    if (q) params.set("q", q);
    if (resourceType) params.set("resourceType", resourceType);
    const { data } = await apiClient.get<PageResponse<Runbook>>(`/runbooks?${params}`);
    return data;
  },

  forResourceType: async (resourceType: string) =>
    (await apiClient.get<Runbook[]>(`/runbooks/by-resource-type/${resourceType}`)).data,

  getById: async (id: number) => (await apiClient.get<Runbook>(`/runbooks/${id}`)).data,

  create: async (req: RunbookRequest) =>
    (await apiClient.post<Runbook>("/runbooks", req)).data,

  update: async (id: number, req: RunbookRequest) =>
    (await apiClient.put<Runbook>(`/runbooks/${id}`, req)).data,

  remove: async (id: number) => {
    await apiClient.delete(`/runbooks/${id}`);
  },
};
