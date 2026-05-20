import { apiClient } from "./client";
import type { CiStatusCode, LifecycleEvent, LifecycleTransitionRequest } from "@/types/lifecycle";

export const lifecycleApi = {
  history: async (ciId: number) => {
    const { data } = await apiClient.get<LifecycleEvent[]>(
      `/inventory/ci/${ciId}/lifecycle/history`);
    return data;
  },

  nextStates: async (ciId: number) => {
    const { data } = await apiClient.get<CiStatusCode[]>(
      `/inventory/ci/${ciId}/lifecycle/next-states`);
    return data;
  },

  transition: async (ciId: number, req: LifecycleTransitionRequest) => {
    const { data } = await apiClient.post<LifecycleEvent>(
      `/inventory/ci/${ciId}/lifecycle/transition`, req);
    return data;
  },
};
