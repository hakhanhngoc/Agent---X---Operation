import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type {
  Incident, IncidentDetail, IncidentRequest, IncidentSearchFilter, IncidentStatus
} from "@/types/incident";

function buildParams(filter: IncidentSearchFilter, page = 0, size = 25, sort?: string) {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("size", String(size));
  if (sort) params.set("sort", sort);
  if (filter.q) params.set("q", filter.q);
  filter.statuses?.forEach((s) => params.append("statuses", s));
  filter.severities?.forEach((s) => params.append("severities", s));
  filter.sources?.forEach((s) => params.append("sources", s));
  if (filter.ciId != null) params.set("ciId", String(filter.ciId));
  return params;
}

export const incidentsApi = {
  list: async (filter: IncidentSearchFilter, page = 0, size = 25, sort = "openedAt,desc") => {
    const params = buildParams(filter, page, size, sort);
    const { data } = await apiClient.get<PageResponse<Incident>>(`/incidents?${params}`);
    return data;
  },

  getById: async (id: number) => (await apiClient.get<IncidentDetail>(`/incidents/${id}`)).data,

  open: async (req: IncidentRequest) =>
    (await apiClient.post<Incident>("/incidents", req)).data,

  comment: async (id: number, message: string) =>
    (await apiClient.post<Incident>(`/incidents/${id}/comment`, { message })).data,

  changeStatus: async (id: number, status: IncidentStatus, message?: string) =>
    (await apiClient.post<Incident>(`/incidents/${id}/status`, { status, message })).data,

  reevaluate: async (id: number) => {
    await apiClient.post(`/incidents/${id}/reevaluate`);
  },
};
