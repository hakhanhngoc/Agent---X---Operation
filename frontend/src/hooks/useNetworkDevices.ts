import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { networkDeviceApi } from "@/lib/api/networkDevices";
import type { CiNetworkDeviceRequest, CiSearchFilter } from "@/types/inventory";

const KEY = ["network-devices"] as const;

export const useNetworkDeviceList = (f: CiSearchFilter, p: number, s: number, sort?: string) =>
  useQuery({ queryKey: [...KEY, "list", f, p, s, sort], queryFn: () => networkDeviceApi.list(f, p, s, sort) });

export const useNetworkDeviceDetail = (id?: number) =>
  useQuery({ queryKey: [...KEY, "detail", id], queryFn: () => networkDeviceApi.getById(id!), enabled: id != null });

export function useCreateNetworkDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CiNetworkDeviceRequest) => networkDeviceApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateNetworkDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: Partial<CiNetworkDeviceRequest> }) => networkDeviceApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteNetworkDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => networkDeviceApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
