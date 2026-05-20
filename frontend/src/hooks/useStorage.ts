import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { storageApi } from "@/lib/api/storage";
import type { CiStorageRequest, CiSearchFilter } from "@/types/inventory";

const KEY = ["storage"] as const;

export const useStorageList = (f: CiSearchFilter, p: number, s: number, sort?: string) =>
  useQuery({ queryKey: [...KEY, "list", f, p, s, sort], queryFn: () => storageApi.list(f, p, s, sort) });

export const useStorageDetail = (id?: number) =>
  useQuery({ queryKey: [...KEY, "detail", id], queryFn: () => storageApi.getById(id!), enabled: id != null });

export function useCreateStorage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CiStorageRequest) => storageApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateStorage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: Partial<CiStorageRequest> }) => storageApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteStorage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => storageApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
