import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { applicationApi } from "@/lib/api/applications";
import type { CiApplicationRequest, CiSearchFilter } from "@/types/inventory";

export const APPLICATIONS_KEY = ["applications"] as const;

export const useApplicationList = (f: CiSearchFilter, p: number, s: number, sort?: string) =>
  useQuery({ queryKey: [...APPLICATIONS_KEY, "list", f, p, s, sort], queryFn: () => applicationApi.list(f, p, s, sort) });

export const useApplicationDetail = (id?: number) =>
  useQuery({ queryKey: [...APPLICATIONS_KEY, "detail", id], queryFn: () => applicationApi.getById(id!), enabled: id != null });

export function useCreateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CiApplicationRequest) => applicationApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: APPLICATIONS_KEY }),
  });
}

export function useUpdateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: Partial<CiApplicationRequest> }) => applicationApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: APPLICATIONS_KEY }),
  });
}

export function useDeleteApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => applicationApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: APPLICATIONS_KEY }),
  });
}

export function useImportApplications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => applicationApi.importFile(file),
    onSuccess: (r) => { if (r.status === "SUCCESS") qc.invalidateQueries({ queryKey: APPLICATIONS_KEY }); },
  });
}
