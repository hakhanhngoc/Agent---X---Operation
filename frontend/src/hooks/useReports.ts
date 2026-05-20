import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reportsApi } from "@/lib/api/reports";

export const REPORT_KEY = ["reports"] as const;

export function useReportTemplates() {
  return useQuery({
    queryKey: [...REPORT_KEY, "templates"],
    queryFn: () => reportsApi.templates(),
    staleTime: 60 * 60_000,
  });
}

export function useReportRuns(page = 0, size = 25) {
  return useQuery({
    queryKey: [...REPORT_KEY, "list", page, size],
    queryFn: () => reportsApi.list(page, size),
    refetchInterval: 5_000,
  });
}

export function useRunReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ templateCode, params }: { templateCode: string; params?: Record<string, unknown> }) =>
      reportsApi.run(templateCode, params),
    onSuccess: () => qc.invalidateQueries({ queryKey: REPORT_KEY }),
  });
}
