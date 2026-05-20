import { useQuery } from "@tanstack/react-query";
import { auditApi } from "@/lib/api/audit";
import type { AuditFilter } from "@/types/audit";

export function useAuditLogs(filter: AuditFilter, page: number, size: number) {
  return useQuery({
    queryKey: ["auditLogs", filter, page, size],
    queryFn: () => auditApi.search(filter, page, size),
  });
}

export function useAuditLogsByEntity(entityType: string | null, entityId: string | null,
                                      page: number, size: number) {
  return useQuery({
    queryKey: ["auditLogs", "byEntity", entityType, entityId, page, size],
    queryFn: () => auditApi.byEntity(entityType!, entityId!, page, size),
    enabled: !!entityType && !!entityId,
  });
}

export function useAuditEntityTypes() {
  return useQuery({
    queryKey: ["auditEntityTypes"],
    queryFn: () => auditApi.entityTypes(),
    staleTime: 5 * 60 * 1000,
  });
}
