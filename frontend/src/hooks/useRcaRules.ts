import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rcaRulesApi } from "@/lib/api/rcaRules";
import type { RcaRuleRequest } from "@/types/rcaRule";

export const RCA_KEY = ["rca-rules"] as const;

export function useRcaRuleList() {
  return useQuery({ queryKey: [...RCA_KEY, "list"], queryFn: () => rcaRulesApi.list() });
}

export function useRcaStrategies() {
  return useQuery({
    queryKey: [...RCA_KEY, "strategies"],
    queryFn: () => rcaRulesApi.strategies(),
    staleTime: 60 * 60_000,
  });
}

export function useRcaRuleDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...RCA_KEY, "detail", id],
    queryFn: () => rcaRulesApi.getById(id!),
    enabled: id != null,
  });
}

export function useCreateRcaRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: RcaRuleRequest) => rcaRulesApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: RCA_KEY }),
  });
}

export function useUpdateRcaRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: RcaRuleRequest }) => rcaRulesApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: RCA_KEY }),
  });
}

export function useDeleteRcaRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => rcaRulesApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: RCA_KEY }),
  });
}
