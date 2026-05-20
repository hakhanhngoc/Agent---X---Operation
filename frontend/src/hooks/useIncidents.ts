import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { incidentsApi } from "@/lib/api/incidents";
import type { IncidentRequest, IncidentSearchFilter, IncidentStatus } from "@/types/incident";

export const INC_KEY = ["incidents"] as const;

export function useIncidentList(filter: IncidentSearchFilter, page: number, size: number, sort?: string) {
  return useQuery({
    queryKey: [...INC_KEY, "list", filter, page, size, sort],
    queryFn: () => incidentsApi.list(filter, page, size, sort),
  });
}

export function useIncidentDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...INC_KEY, "detail", id],
    queryFn: () => incidentsApi.getById(id!),
    enabled: id != null,
  });
}

export function useOpenIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: IncidentRequest) => incidentsApi.open(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: INC_KEY }),
  });
}

export function useCommentIncident(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (message: string) => incidentsApi.comment(id, message),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...INC_KEY, "detail", id] }),
  });
}

export function useChangeIncidentStatus(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { status: IncidentStatus; message?: string }) =>
      incidentsApi.changeStatus(id, vars.status, vars.message),
    onSuccess: () => qc.invalidateQueries({ queryKey: INC_KEY }),
  });
}

export function useReevaluateIncident(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => incidentsApi.reevaluate(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...INC_KEY, "detail", id] }),
  });
}
