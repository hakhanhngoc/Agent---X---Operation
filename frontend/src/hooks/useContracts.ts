import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { contractsApi } from "@/lib/api/contracts";
import type { ContractRequest, ContractSearchFilter } from "@/types/contract";

export const CONTRACTS_KEY = ["contracts"] as const;

export function useContractList(filter: ContractSearchFilter, page: number, size: number, sort?: string) {
  return useQuery({
    queryKey: [...CONTRACTS_KEY, "list", filter, page, size, sort],
    queryFn: () => contractsApi.list(filter, page, size, sort),
  });
}

export function useContractDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...CONTRACTS_KEY, "detail", id],
    queryFn: () => contractsApi.getById(id!),
    enabled: id != null,
  });
}

export function useCreateContract() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ContractRequest) => contractsApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: CONTRACTS_KEY }),
  });
}

export function useUpdateContract() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: ContractRequest }) => contractsApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: CONTRACTS_KEY }),
  });
}

export function useDeleteContract() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => contractsApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: CONTRACTS_KEY }),
  });
}
