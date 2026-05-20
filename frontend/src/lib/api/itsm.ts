import { apiClient } from "./client";
import type {
  CreateTicketRequest,
  ItsmConfig,
  ItsmConfigRequest,
  LinkTicketRequest,
  Ticket,
} from "@/types/itsm";

export const itsmApi = {
  configs: {
    list: async () => (await apiClient.get<ItsmConfig[]>("/itsm/configs")).data,
    getById: async (id: number) => (await apiClient.get<ItsmConfig>(`/itsm/configs/${id}`)).data,
    create: async (req: ItsmConfigRequest) =>
      (await apiClient.post<ItsmConfig>("/itsm/configs", req)).data,
    update: async (id: number, req: ItsmConfigRequest) =>
      (await apiClient.put<ItsmConfig>(`/itsm/configs/${id}`, req)).data,
    remove: async (id: number) => {
      await apiClient.delete(`/itsm/configs/${id}`);
    },
    test: async (id: number) =>
      (await apiClient.post<{ ok: boolean }>(`/itsm/configs/${id}/test`)).data,
  },

  tickets: {
    listForCi: async (ciId: number) =>
      (await apiClient.get<Ticket[]>(`/itsm/ci/${ciId}/tickets`)).data,
    create: async (req: CreateTicketRequest) =>
      (await apiClient.post<Ticket>("/itsm/tickets", req)).data,
    link: async (req: LinkTicketRequest) =>
      (await apiClient.post<Ticket>("/itsm/tickets/link", req)).data,
    unlink: async (linkId: number) => {
      await apiClient.delete(`/itsm/tickets/${linkId}`);
    },
  },
};
