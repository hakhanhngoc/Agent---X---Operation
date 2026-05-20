import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { itsmApi } from "@/lib/api/itsm";
import type { CreateTicketRequest, ItsmConfigRequest, LinkTicketRequest } from "@/types/itsm";

export const ITSM_KEY = ["itsm"] as const;

export function useItsmConfigs() {
  return useQuery({
    queryKey: [...ITSM_KEY, "configs"],
    queryFn: () => itsmApi.configs.list(),
  });
}

export function useItsmConfig(id: number | undefined) {
  return useQuery({
    queryKey: [...ITSM_KEY, "configs", id],
    queryFn: () => itsmApi.configs.getById(id!),
    enabled: id != null,
  });
}

export function useCreateItsmConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ItsmConfigRequest) => itsmApi.configs.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...ITSM_KEY, "configs"] }),
  });
}

export function useUpdateItsmConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: ItsmConfigRequest }) =>
      itsmApi.configs.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...ITSM_KEY, "configs"] }),
  });
}

export function useDeleteItsmConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => itsmApi.configs.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...ITSM_KEY, "configs"] }),
  });
}

export function useTestItsmConfig() {
  return useMutation({ mutationFn: (id: number) => itsmApi.configs.test(id) });
}

export function useCiTickets(ciId: number | undefined) {
  return useQuery({
    queryKey: [...ITSM_KEY, "tickets", ciId],
    queryFn: () => itsmApi.tickets.listForCi(ciId!),
    enabled: ciId != null,
  });
}

export function useCreateTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateTicketRequest) => itsmApi.tickets.create(req),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: [...ITSM_KEY, "tickets", vars.ciId] });
    },
  });
}

export function useLinkTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: LinkTicketRequest) => itsmApi.tickets.link(req),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: [...ITSM_KEY, "tickets", vars.ciId] });
    },
  });
}

export function useUnlinkTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (linkId: number) => itsmApi.tickets.unlink(linkId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...ITSM_KEY, "tickets"] }),
  });
}
