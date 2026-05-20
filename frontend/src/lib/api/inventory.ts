import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type {
  CiServer,
  CiServerCreateRequest,
  CiServerUpdateRequest,
  CiSearchFilter,
} from "@/types/inventory";
import type { ImportResult } from "@/types/import";
import type { ServerHealthReport } from "@/types/serverAgent";

const BASE = "/inventory/servers";

export const serverApi = {
  list: async (filter: CiSearchFilter, page = 0, size = 25, sort?: string) => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("size", String(size));
    if (sort) params.set("sort", sort);
    if (filter.q) params.set("q", filter.q);
    filter.statuses?.forEach((s) => params.append("statuses", s));
    filter.environments?.forEach((e) => params.append("environments", e));
    filter.criticality?.forEach((c) => params.append("criticality", c));
    if (filter.ownerId != null) params.set("ownerId", String(filter.ownerId));
    filter.tags?.forEach((t) => params.append("tags", t));
    const { data } = await apiClient.get<PageResponse<CiServer>>(`${BASE}?${params}`);
    return data;
  },

  getById: async (id: number) => {
    const { data } = await apiClient.get<CiServer>(`${BASE}/${id}`);
    return data;
  },

  create: async (req: CiServerCreateRequest) => {
    const { data } = await apiClient.post<CiServer>(BASE, req);
    return data;
  },

  update: async (id: number, req: CiServerUpdateRequest) => {
    const { data } = await apiClient.put<CiServer>(`${BASE}/${id}`, req);
    return data;
  },

  remove: async (id: number) => {
    await apiClient.delete(`${BASE}/${id}`);
  },

  importFile: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const { data } = await apiClient.post<ImportResult>(`${BASE}/import`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },

  exportFile: async (filter: CiSearchFilter, lang: "vi" | "en") => {
    const params = new URLSearchParams({ lang });
    if (filter.q) params.set("q", filter.q);
    filter.statuses?.forEach((s) => params.append("statuses", s));
    filter.environments?.forEach((e) => params.append("environments", e));
    const resp = await apiClient.get<Blob>(`${BASE}/export?${params}`, {
      responseType: "blob",
    });
    return resp.data;
  },

  downloadTemplate: async (lang: "vi" | "en") => {
    const resp = await apiClient.get<Blob>(`${BASE}/template?lang=${lang}`, {
      responseType: "blob",
    });
    return resp.data;
  },

  // Trigger Server Health Check qua BE — BE đọc SSH config từ CMDB, gọi Python agent.
  // Trả về `{ history_id, report }` giống `serverAgentApi.check()` ở /agent-api.
  runHealthCheck: async (id: number) => {
    const { data } = await apiClient.post<{ history_id: string; report: ServerHealthReport }>(
      `${BASE}/${id}/health-check`,
      undefined,
      { timeout: 120_000 }
    );
    return data;
  },
};
