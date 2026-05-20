import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cloudResourceApi } from "@/lib/api/cloudResources";
import type { CiCloudResourceRequest, CiSearchFilter } from "@/types/inventory";

const KEY = ["cloud-resources"] as const;

export const useCloudResourceList = (f: CiSearchFilter, p: number, s: number, sort?: string) =>
  useQuery({ queryKey: [...KEY, "list", f, p, s, sort], queryFn: () => cloudResourceApi.list(f, p, s, sort) });

export const useCloudResourceDetail = (id?: number) =>
  useQuery({ queryKey: [...KEY, "detail", id], queryFn: () => cloudResourceApi.getById(id!), enabled: id != null });

export function useCreateCloudResource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CiCloudResourceRequest) => cloudResourceApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateCloudResource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: Partial<CiCloudResourceRequest> }) => cloudResourceApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteCloudResource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => cloudResourceApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
