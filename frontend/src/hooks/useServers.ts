import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { serverApi } from "@/lib/api/inventory";
import type { CiSearchFilter, CiServerCreateRequest, CiServerUpdateRequest } from "@/types/inventory";

export const SERVERS_KEY = ["servers"] as const;

export function useServerList(filter: CiSearchFilter, page: number, size: number, sort?: string) {
  return useQuery({
    queryKey: [...SERVERS_KEY, "list", filter, page, size, sort],
    queryFn: () => serverApi.list(filter, page, size, sort),
  });
}

export function useServerDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...SERVERS_KEY, "detail", id],
    queryFn: () => serverApi.getById(id!),
    enabled: id != null,
  });
}

export function useCreateServer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CiServerCreateRequest) => serverApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: SERVERS_KEY }),
  });
}

export function useUpdateServer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: CiServerUpdateRequest }) => serverApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: SERVERS_KEY }),
  });
}

export function useDeleteServer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => serverApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: SERVERS_KEY }),
  });
}

export function useImportServers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => serverApi.importFile(file),
    onSuccess: (result) => {
      if (result.status === "SUCCESS") qc.invalidateQueries({ queryKey: SERVERS_KEY });
    },
  });
}
