import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type { AuditFilter, AuditLog } from "@/types/audit";

const BASE = "/audit-logs";

export const auditApi = {
  search: async (filter: AuditFilter, page = 0, size = 25) => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("size", String(size));
    params.set("sort", "occurredAt,desc");
    if (filter.from) params.set("from", filter.from);
    if (filter.to) params.set("to", filter.to);
    if (filter.userId != null) params.set("userId", String(filter.userId));
    if (filter.entityType) params.set("entityType", filter.entityType);
    if (filter.action) params.set("action", filter.action);
    const { data } = await apiClient.get<PageResponse<AuditLog>>(`${BASE}?${params}`);
    return data;
  },

  byEntity: async (entityType: string, entityId: string, page = 0, size = 25) => {
    const params = new URLSearchParams({
      entityType,
      entityId,
      page: String(page),
      size: String(size),
      sort: "occurredAt,desc",
    });
    const { data } = await apiClient.get<PageResponse<AuditLog>>(`${BASE}/by-entity?${params}`);
    return data;
  },

  entityTypes: async () => {
    const { data } = await apiClient.get<string[]>(`${BASE}/entity-types`);
    return data;
  },

  exportCsv: async (filter: AuditFilter & { entityId?: string }) => {
    const params = new URLSearchParams();
    if (filter.from) params.set("from", filter.from);
    if (filter.to) params.set("to", filter.to);
    if (filter.userId != null) params.set("userId", String(filter.userId));
    if (filter.entityType) params.set("entityType", filter.entityType);
    if (filter.entityId) params.set("entityId", filter.entityId);
    if (filter.action) params.set("action", filter.action);
    const resp = await apiClient.get<Blob>(`${BASE}/export?${params}`, { responseType: "blob" });
    return resp.data;
  },
};
