import { apiClient } from "./client";
import type { AuthProvider, AuthProviderRequest } from "@/types/authProvider";

export const authProvidersApi = {
  list: async () => (await apiClient.get<AuthProvider[]>("/auth/providers")).data,

  get: async (id: number) => (await apiClient.get<AuthProvider>(`/auth/providers/${id}`)).data,

  create: async (req: AuthProviderRequest) =>
    (await apiClient.post<AuthProvider>("/auth/providers", req)).data,

  update: async (id: number, req: AuthProviderRequest) =>
    (await apiClient.put<AuthProvider>(`/auth/providers/${id}`, req)).data,

  remove: async (id: number) => {
    await apiClient.delete(`/auth/providers/${id}`);
  },

  test: async (id: number) =>
    (await apiClient.post<{ ok: boolean; message: string }>(`/auth/providers/${id}/test`)).data,
};
