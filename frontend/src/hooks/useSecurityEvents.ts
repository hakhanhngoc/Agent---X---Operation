import { useQuery } from "@tanstack/react-query";
import { securityEventsApi } from "@/lib/api/securityEvents";

export function useSecurityEventList(page = 0, size = 50) {
  return useQuery({
    queryKey: ["security-events", page, size],
    queryFn: () => securityEventsApi.list(page, size),
    refetchInterval: 30_000,
  });
}
