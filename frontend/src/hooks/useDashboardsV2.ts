import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dashboardsV2Api } from "@/lib/api/dashboardsV2";
import type { DashboardRequest } from "@/types/dashboardv2";

export const DASH_KEY = ["dashboards-v2"] as const;

export function useDashboardList() {
  return useQuery({ queryKey: [...DASH_KEY, "list"], queryFn: () => dashboardsV2Api.list() });
}

export function useDashboardDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...DASH_KEY, "detail", id],
    queryFn: () => dashboardsV2Api.getById(id!),
    enabled: id != null,
  });
}

export function useWidgetData(widgetId: number | undefined) {
  return useQuery({
    queryKey: [...DASH_KEY, "widget", widgetId],
    queryFn: () => dashboardsV2Api.widgetData(widgetId!),
    enabled: widgetId != null,
    refetchInterval: 60_000,
  });
}

export function useCreateDashboard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: DashboardRequest) => dashboardsV2Api.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: DASH_KEY }),
  });
}

export function useUpdateDashboard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: DashboardRequest }) => dashboardsV2Api.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: DASH_KEY }),
  });
}

export function useDeleteDashboard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => dashboardsV2Api.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: DASH_KEY }),
  });
}
