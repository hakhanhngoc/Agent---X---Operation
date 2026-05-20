import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type {
  InboxItem, Subscription, SubscriptionRequest,
  WebhookEndpoint, WebhookRequest
} from "@/types/notifications";

export const notificationsApi = {
  inbox: async (page = 0, size = 20) => {
    const { data } = await apiClient.get<PageResponse<InboxItem>>(
      `/notifications/inbox?page=${page}&size=${size}`);
    return data;
  },

  unreadCount: async () => {
    const { data } = await apiClient.get<{ count: number }>("/notifications/inbox/unread-count");
    return data.count;
  },

  markRead: async (deliveryId: number) => {
    await apiClient.post(`/notifications/inbox/${deliveryId}/read`);
  },

  markAllRead: async () => {
    const { data } = await apiClient.post<{ updated: number }>("/notifications/inbox/read-all");
    return data.updated;
  },

  subscriptions: async () => {
    const { data } = await apiClient.get<Subscription[]>("/notifications/subscriptions");
    return data;
  },

  upsertSubscription: async (req: SubscriptionRequest) => {
    const { data } = await apiClient.put<Subscription>("/notifications/subscriptions", req);
    return data;
  },

  eventTypes: async () => {
    const { data } = await apiClient.get<string[]>("/notifications/event-types");
    return data;
  },

  webhooks: {
    list: async () => (await apiClient.get<WebhookEndpoint[]>("/notifications/webhooks")).data,
    create: async (req: WebhookRequest) =>
      (await apiClient.post<WebhookEndpoint>("/notifications/webhooks", req)).data,
    update: async (id: number, req: WebhookRequest) =>
      (await apiClient.put<WebhookEndpoint>(`/notifications/webhooks/${id}`, req)).data,
    remove: async (id: number) => {
      await apiClient.delete(`/notifications/webhooks/${id}`);
    },
  },
};
