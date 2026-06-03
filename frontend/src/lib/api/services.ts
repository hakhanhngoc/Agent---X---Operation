import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type {
  ServiceCiLink,
  ServiceCiLinkRequest,
  ServiceHealth,
  ServiceInstance,
  ServiceRelationshipRequest,
  ServiceRequest,
  ServiceSearchFilter,
  ServiceSlaHistory,
  ServiceSpecification,
  ServiceSpecificationRequest,
  ServiceState,
  ServiceStateHistory,
  ServiceTransitionRequest,
  ServiceTreeNode,
  ServiceType,
} from "@/types/service";

const BASE = "/services";
const SPEC = "/service-specifications";

export const serviceApi = {
  list: async (filter: ServiceSearchFilter, page = 0, size = 25, sort?: string) => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("size", String(size));
    if (sort) params.set("sort", sort);
    if (filter.q) params.set("q", filter.q);
    filter.types?.forEach((v) => params.append("types", v));
    filter.states?.forEach((v) => params.append("states", v));
    filter.criticalities?.forEach((v) => params.append("criticalities", v));
    filter.healthStatuses?.forEach((v) => params.append("healthStatuses", v));
    if (filter.customer) params.set("customer", filter.customer);
    if (filter.ciId != null) params.set("ciId", String(filter.ciId));
    if (filter.specificationId != null) params.set("specificationId", String(filter.specificationId));
    const { data } = await apiClient.get<PageResponse<ServiceInstance>>(`${BASE}?${params}`);
    return data;
  },

  getById: async (id: number) => {
    const { data } = await apiClient.get<ServiceInstance>(`${BASE}/${id}`);
    return data;
  },

  create: async (req: ServiceRequest) => {
    const { data } = await apiClient.post<ServiceInstance>(BASE, req);
    return data;
  },

  update: async (id: number, req: ServiceRequest) => {
    const { data } = await apiClient.put<ServiceInstance>(`${BASE}/${id}`, req);
    return data;
  },

  remove: async (id: number) => {
    await apiClient.delete(`${BASE}/${id}`);
  },

  // ---- Links Service × CI ----
  listCis: async (id: number) => {
    const { data } = await apiClient.get<ServiceCiLink[]>(`${BASE}/${id}/cis`);
    return data;
  },
  linkCi: async (id: number, req: ServiceCiLinkRequest) => {
    const { data } = await apiClient.post<ServiceCiLink>(`${BASE}/${id}/cis`, req);
    return data;
  },
  unlinkCi: async (id: number, linkId: number) => {
    await apiClient.delete(`${BASE}/${id}/cis/${linkId}`);
  },

  // ---- Children ----
  addChild: async (id: number, req: ServiceRelationshipRequest) => {
    await apiClient.post(`${BASE}/${id}/children`, req);
  },
  removeChild: async (id: number, childId: number) => {
    await apiClient.delete(`${BASE}/${id}/children/${childId}`);
  },
  getTree: async (id: number) => {
    const { data } = await apiClient.get<ServiceTreeNode>(`${BASE}/${id}/tree`);
    return data;
  },

  // ---- State machine ----
  nextStates: async (id: number) => {
    const { data } = await apiClient.get<ServiceState[]>(`${BASE}/${id}/next-states`);
    return data;
  },
  transition: async (id: number, req: ServiceTransitionRequest) => {
    const { data } = await apiClient.post<ServiceInstance>(`${BASE}/${id}/transition`, req);
    return data;
  },
  getStateHistory: async (id: number) => {
    const { data } = await apiClient.get<ServiceStateHistory[]>(`${BASE}/${id}/state-history`);
    return data;
  },

  // ---- Health + SLA ----
  getHealth: async (id: number) => {
    const { data } = await apiClient.get<ServiceHealth>(`${BASE}/${id}/health`);
    return data;
  },
  getSlaHistory: async (id: number) => {
    const { data } = await apiClient.get<ServiceSlaHistory[]>(`${BASE}/${id}/sla-history`);
    return data;
  },

  // ---- By CI (for CI detail "services using this CI") ----
  findByCi: async (ciId: number) => {
    const { data } = await apiClient.get<ServiceInstance[]>(`${BASE}/by-ci/${ciId}`);
    return data;
  },
};

export const serviceSpecificationApi = {
  list: async (q?: string, type?: ServiceType, isActive?: boolean, page = 0, size = 25, sort?: string) => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("size", String(size));
    if (sort) params.set("sort", sort);
    if (q) params.set("q", q);
    if (type) params.set("type", type);
    if (isActive != null) params.set("isActive", String(isActive));
    const { data } = await apiClient.get<PageResponse<ServiceSpecification>>(`${SPEC}?${params}`);
    return data;
  },

  listActiveByType: async (type: ServiceType) => {
    const { data } = await apiClient.get<ServiceSpecification[]>(`${SPEC}/active?type=${type}`);
    return data;
  },

  getById: async (id: number) => {
    const { data } = await apiClient.get<ServiceSpecification>(`${SPEC}/${id}`);
    return data;
  },

  create: async (req: ServiceSpecificationRequest) => {
    const { data } = await apiClient.post<ServiceSpecification>(SPEC, req);
    return data;
  },

  update: async (id: number, req: ServiceSpecificationRequest) => {
    const { data } = await apiClient.put<ServiceSpecification>(`${SPEC}/${id}`, req);
    return data;
  },

  remove: async (id: number) => {
    await apiClient.delete(`${SPEC}/${id}`);
  },
};
