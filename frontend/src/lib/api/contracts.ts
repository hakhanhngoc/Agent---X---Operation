import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type { Contract, ContractRequest, ContractSearchFilter } from "@/types/contract";

function buildParams(filter: ContractSearchFilter, page = 0, size = 25, sort?: string) {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("size", String(size));
  if (sort) params.set("sort", sort);
  if (filter.q) params.set("q", filter.q);
  if (filter.vendor) params.set("vendor", filter.vendor);
  filter.types?.forEach((t) => params.append("types", t));
  filter.statuses?.forEach((s) => params.append("statuses", s));
  if (filter.ownerId != null) params.set("ownerId", String(filter.ownerId));
  if (filter.ciId != null) params.set("ciId", String(filter.ciId));
  if (filter.expiringWithinDays != null) params.set("expiringWithinDays", String(filter.expiringWithinDays));
  return params;
}

export const contractsApi = {
  list: async (filter: ContractSearchFilter, page = 0, size = 25, sort = "endDate,asc") => {
    const params = buildParams(filter, page, size, sort);
    const { data } = await apiClient.get<PageResponse<Contract>>(`/contracts?${params}`);
    return data;
  },

  getById: async (id: number) => (await apiClient.get<Contract>(`/contracts/${id}`)).data,

  create: async (req: ContractRequest) =>
    (await apiClient.post<Contract>("/contracts", req)).data,

  update: async (id: number, req: ContractRequest) =>
    (await apiClient.put<Contract>(`/contracts/${id}`, req)).data,

  remove: async (id: number) => {
    await apiClient.delete(`/contracts/${id}`);
  },
};
