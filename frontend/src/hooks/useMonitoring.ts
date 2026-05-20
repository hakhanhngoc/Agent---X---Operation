import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { monitoringApi } from "@/lib/api/monitoring";
import type { MonitoringSourceRequest } from "@/types/monitoring";

export const MON_KEY = ["monitoring"] as const;

export function useMonitoringSources() {
  return useQuery({
    queryKey: [...MON_KEY, "sources"],
    queryFn: () => monitoringApi.sources.list(),
  });
}

export function useMonitoringSource(id: number | undefined) {
  return useQuery({
    queryKey: [...MON_KEY, "sources", id],
    queryFn: () => monitoringApi.sources.getById(id!),
    enabled: id != null,
  });
}

export function useCreateMonitoringSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: MonitoringSourceRequest) => monitoringApi.sources.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...MON_KEY, "sources"] }),
  });
}

export function useUpdateMonitoringSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: MonitoringSourceRequest }) =>
      monitoringApi.sources.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...MON_KEY, "sources"] }),
  });
}

export function useDeleteMonitoringSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => monitoringApi.sources.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...MON_KEY, "sources"] }),
  });
}

export function useTestMonitoringSource() {
  return useMutation({
    mutationFn: (id: number) => monitoringApi.sources.test(id),
  });
}

export function useAutoMatchSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => monitoringApi.sources.autoMatch(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: MON_KEY }),
  });
}

export function useCiHealth(ciId: number | undefined) {
  return useQuery({
    queryKey: [...MON_KEY, "health", ciId],
    queryFn: () => monitoringApi.ciHealth(ciId!),
    enabled: ciId != null,
    refetchInterval: 60_000,
  });
}

export function useCiMonitoringLinks(ciId: number | undefined) {
  return useQuery({
    queryKey: [...MON_KEY, "links", ciId],
    queryFn: () => monitoringApi.ciLinks(ciId!),
    enabled: ciId != null,
  });
}

export function useLinkCi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ciId, sourceId, externalRef }: { ciId: number; sourceId: number; externalRef: string }) =>
      monitoringApi.link(ciId, sourceId, externalRef),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: [...MON_KEY, "links", vars.ciId] });
      qc.invalidateQueries({ queryKey: [...MON_KEY, "health", vars.ciId] });
    },
  });
}

export function useUnlinkCi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (linkId: number) => monitoringApi.unlink(linkId),
    onSuccess: () => qc.invalidateQueries({ queryKey: MON_KEY }),
  });
}
