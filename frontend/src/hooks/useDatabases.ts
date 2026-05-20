import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { databaseApi } from "@/lib/api/databases";
import type { CiDatabaseRequest, CiSearchFilter } from "@/types/inventory";

export const DATABASES_KEY = ["databases"] as const;

export const useDatabaseList = (f: CiSearchFilter, p: number, s: number, sort?: string) =>
  useQuery({ queryKey: [...DATABASES_KEY, "list", f, p, s, sort], queryFn: () => databaseApi.list(f, p, s, sort) });

export const useDatabaseDetail = (id?: number) =>
  useQuery({ queryKey: [...DATABASES_KEY, "detail", id], queryFn: () => databaseApi.getById(id!), enabled: id != null });

export function useCreateDatabase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CiDatabaseRequest) => databaseApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: DATABASES_KEY }),
  });
}

export function useUpdateDatabase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: Partial<CiDatabaseRequest> }) => databaseApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: DATABASES_KEY }),
  });
}

export function useDeleteDatabase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => databaseApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: DATABASES_KEY }),
  });
}

export function useImportDatabases() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => databaseApi.importFile(file),
    onSuccess: (r) => { if (r.status === "SUCCESS") qc.invalidateQueries({ queryKey: DATABASES_KEY }); },
  });
}
