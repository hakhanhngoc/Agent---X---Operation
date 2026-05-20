import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";
import type { SecurityEvent } from "@/types/securityEvent";

export const securityEventsApi = {
  list: async (page = 0, size = 50) =>
    (await apiClient.get<PageResponse<SecurityEvent>>(`/security-events?page=${page}&size=${size}&sort=occurredAt,desc`)).data,
};
