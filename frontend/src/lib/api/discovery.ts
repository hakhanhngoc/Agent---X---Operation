import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type {
  CredentialRequest, DiscoveryCredential,
  DiscoveryFinding, DiscoverySession, SessionRequest
} from "@/types/discovery";

export const discoveryApi = {
  sessions: {
    list: async (page = 0, size = 25) =>
      (await apiClient.get<PageResponse<DiscoverySession>>(`/discovery/sessions?page=${page}&size=${size}`)).data,

    get: async (id: number) =>
      (await apiClient.get<DiscoverySession>(`/discovery/sessions/${id}`)).data,

    findings: async (id: number) =>
      (await apiClient.get<DiscoveryFinding[]>(`/discovery/sessions/${id}/findings`)).data,

    run: async (req: SessionRequest) =>
      (await apiClient.post<DiscoverySession>("/discovery/sessions", req)).data,
  },

  findings: {
    applyOne: async (findingId: number) =>
      (await apiClient.post<{ action: string }>(`/discovery/sessions/findings/${findingId}/apply`)).data,

    applyBatch: async (findingIds: number[]) =>
      (await apiClient.post<{ created: number; updated: number; skipped: number }>(
          "/discovery/sessions/findings/apply-batch", { findingIds })).data,

    ignore: async (findingId: number) => {
      await apiClient.post(`/discovery/sessions/findings/${findingId}/ignore`);
    },
  },

  credentials: {
    list: async () =>
      (await apiClient.get<DiscoveryCredential[]>("/discovery/credentials")).data,

    create: async (req: CredentialRequest) =>
      (await apiClient.post<DiscoveryCredential>("/discovery/credentials", req)).data,

    update: async (id: number, req: CredentialRequest) =>
      (await apiClient.put<DiscoveryCredential>(`/discovery/credentials/${id}`, req)).data,

    remove: async (id: number) => {
      await apiClient.delete(`/discovery/credentials/${id}`);
    },
  },
};
