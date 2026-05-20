export type NotificationChannel = "INBOX" | "EMAIL" | "WEBHOOK";

export interface InboxItem {
  deliveryId: number;
  eventId: number;
  eventType: string;
  entityType: string | null;
  entityId: string | null;
  severity: "INFO" | "WARNING" | "ERROR";
  subject: string;
  body: string;
  occurredAt: string;
  readAt: string | null;
  payload: Record<string, unknown>;
}

export interface Subscription {
  id: number;
  eventType: string;
  channel: NotificationChannel;
  enabled: boolean;
}

export interface SubscriptionRequest {
  eventType: string;
  channel: NotificationChannel;
  enabled: boolean;
}

export interface WebhookEndpoint {
  id: number;
  name: string;
  url: string;
  hasSecret: boolean;
  eventTypes: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookRequest {
  name: string;
  url: string;
  secret?: string;
  eventTypes: string;
  enabled?: boolean;
}
