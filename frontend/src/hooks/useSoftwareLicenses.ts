import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { softwareLicenseApi } from "@/lib/api/softwareLicenses";
import type { CiSoftwareLicenseRequest, CiSearchFilter } from "@/types/inventory";

const KEY = ["software-licenses"] as const;

export const useSoftwareLicenseList = (f: CiSearchFilter, p: number, s: number, sort?: string) =>
  useQuery({ queryKey: [...KEY, "list", f, p, s, sort], queryFn: () => softwareLicenseApi.list(f, p, s, sort) });

export const useSoftwareLicenseDetail = (id?: number) =>
  useQuery({ queryKey: [...KEY, "detail", id], queryFn: () => softwareLicenseApi.getById(id!), enabled: id != null });

export function useCreateSoftwareLicense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CiSoftwareLicenseRequest) => softwareLicenseApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateSoftwareLicense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: Partial<CiSoftwareLicenseRequest> }) => softwareLicenseApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteSoftwareLicense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => softwareLicenseApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
