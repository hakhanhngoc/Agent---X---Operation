/**
 * Generic factory for inventory API clients — used by databases & applications.
 * Server uses a hand-rolled client (lib/api/inventory.ts) for backward compat.
 */
import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type { CiSearchFilter } from "@/types/inventory";
import type { ImportResult } from "@/types/import";

export function makeCiApi<T, CreateReq, UpdateReq>(basePath: string) {
  return {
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
      const { data } = await apiClient.get<PageResponse<T>>(`${basePath}?${params}`);
      return data;
    },

    getById: async (id: number) => {
      const { data } = await apiClient.get<T>(`${basePath}/${id}`);
      return data;
    },

    create: async (req: CreateReq) => {
      const { data } = await apiClient.post<T>(basePath, req);
      return data;
    },

    update: async (id: number, req: UpdateReq) => {
      const { data } = await apiClient.put<T>(`${basePath}/${id}`, req);
      return data;
    },

    remove: async (id: number) => {
      await apiClient.delete(`${basePath}/${id}`);
    },

    importFile: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const { data } = await apiClient.post<ImportResult>(`${basePath}/import`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return data;
    },

    exportFile: async (filter: CiSearchFilter, lang: "vi" | "en") => {
      const params = new URLSearchParams({ lang });
      if (filter.q) params.set("q", filter.q);
      filter.statuses?.forEach((s) => params.append("statuses", s));
      filter.environments?.forEach((e) => params.append("environments", e));
      const resp = await apiClient.get<Blob>(`${basePath}/export?${params}`, { responseType: "blob" });
      return resp.data;
    },

    downloadTemplate: async (lang: "vi" | "en") => {
      const resp = await apiClient.get<Blob>(`${basePath}/template?lang=${lang}`, { responseType: "blob" });
      return resp.data;
    },
  };
}
