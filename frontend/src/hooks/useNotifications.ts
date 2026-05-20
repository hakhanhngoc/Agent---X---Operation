import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notificationsApi } from "@/lib/api/notifications";
import type { SubscriptionRequest, WebhookRequest } from "@/types/notifications";

export const NOTIF_KEY = ["notifications"] as const;

export function useInbox(page: number, size: number) {
  return useQuery({
    queryKey: [...NOTIF_KEY, "inbox", page, size],
    queryFn: () => notificationsApi.inbox(page, size),
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: [...NOTIF_KEY, "unread"],
    queryFn: () => notificationsApi.unreadCount(),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (deliveryId: number) => notificationsApi.markRead(deliveryId),
    onSuccess: () => qc.invalidateQueries({ queryKey: NOTIF_KEY }),
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: NOTIF_KEY }),
  });
}

export function useSubscriptions() {
  return useQuery({
    queryKey: [...NOTIF_KEY, "subs"],
    queryFn: () => notificationsApi.subscriptions(),
  });
}

export function useEventTypes() {
  return useQuery({
    queryKey: [...NOTIF_KEY, "event-types"],
    queryFn: () => notificationsApi.eventTypes(),
    staleTime: 60 * 60_000,
  });
}

export function useUpsertSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: SubscriptionRequest) => notificationsApi.upsertSubscription(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...NOTIF_KEY, "subs"] }),
  });
}

export function useWebhooks() {
  return useQuery({
    queryKey: [...NOTIF_KEY, "webhooks"],
    queryFn: () => notificationsApi.webhooks.list(),
  });
}

export function useCreateWebhook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: WebhookRequest) => notificationsApi.webhooks.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...NOTIF_KEY, "webhooks"] }),
  });
}

export function useUpdateWebhook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: WebhookRequest }) =>
      notificationsApi.webhooks.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...NOTIF_KEY, "webhooks"] }),
  });
}

export function useDeleteWebhook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => notificationsApi.webhooks.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...NOTIF_KEY, "webhooks"] }),
  });
}
