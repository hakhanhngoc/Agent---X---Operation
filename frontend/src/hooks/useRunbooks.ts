import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { runbooksApi } from "@/lib/api/runbooks";
import type { RunbookRequest } from "@/types/runbook";

export const RUNBOOK_KEY = ["runbooks"] as const;

export function useRunbookList(q?: string, resourceType?: string, page = 0, size = 50) {
  return useQuery({
    queryKey: [...RUNBOOK_KEY, "list", q, resourceType, page, size],
    queryFn: () => runbooksApi.list(q, resourceType, page, size),
  });
}

export function useRunbookDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...RUNBOOK_KEY, "detail", id],
    queryFn: () => runbooksApi.getById(id!),
    enabled: id != null,
  });
}

export function useRunbooksForResourceType(resourceType: string | undefined) {
  return useQuery({
    queryKey: [...RUNBOOK_KEY, "by-type", resourceType],
    queryFn: () => runbooksApi.forResourceType(resourceType!),
    enabled: resourceType != null,
  });
}

export function useCreateRunbook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: RunbookRequest) => runbooksApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: RUNBOOK_KEY }),
  });
}

export function useUpdateRunbook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: RunbookRequest }) => runbooksApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: RUNBOOK_KEY }),
  });
}

export function useDeleteRunbook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => runbooksApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: RUNBOOK_KEY }),
  });
}
