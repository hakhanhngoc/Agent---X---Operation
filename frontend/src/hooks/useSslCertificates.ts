import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sslCertificateApi } from "@/lib/api/sslCertificates";
import type { CiSslCertificateRequest, CiSearchFilter } from "@/types/inventory";

const KEY = ["ssl-certificates"] as const;

export const useSslCertificateList = (f: CiSearchFilter, p: number, s: number, sort?: string) =>
  useQuery({ queryKey: [...KEY, "list", f, p, s, sort], queryFn: () => sslCertificateApi.list(f, p, s, sort) });

export const useSslCertificateDetail = (id?: number) =>
  useQuery({ queryKey: [...KEY, "detail", id], queryFn: () => sslCertificateApi.getById(id!), enabled: id != null });

export const useExpiringSslCertificates = (days = 60) =>
  useQuery({ queryKey: [...KEY, "expiring", days], queryFn: () => sslCertificateApi.expiring(days) });

export function useCreateSslCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CiSslCertificateRequest) => sslCertificateApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateSslCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: Partial<CiSslCertificateRequest> }) => sslCertificateApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteSslCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => sslCertificateApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
