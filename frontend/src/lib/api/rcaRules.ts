import { apiClient } from "./client";
import type { RcaRule, RcaRuleRequest, RcaStrategy } from "@/types/rcaRule";

export const rcaRulesApi = {
  list: async () => (await apiClient.get<RcaRule[]>("/rca-rules")).data,

  strategies: async () => (await apiClient.get<RcaStrategy[]>("/rca-rules/strategies")).data,

  getById: async (id: number) => (await apiClient.get<RcaRule>(`/rca-rules/${id}`)).data,

  create: async (req: RcaRuleRequest) =>
    (await apiClient.post<RcaRule>("/rca-rules", req)).data,

  update: async (id: number, req: RcaRuleRequest) =>
    (await apiClient.put<RcaRule>(`/rca-rules/${id}`, req)).data,

  remove: async (id: number) => {
    await apiClient.delete(`/rca-rules/${id}`);
  },
};
