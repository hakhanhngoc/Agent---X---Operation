import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { discoveryApi } from "@/lib/api/discovery";
import type { CredentialRequest, SessionRequest } from "@/types/discovery";

export const DISCOVERY_KEY = ["discovery"] as const;

export function useSessionList(page = 0, size = 25) {
  return useQuery({
    queryKey: [...DISCOVERY_KEY, "sessions", page, size],
    queryFn: () => discoveryApi.sessions.list(page, size),
    refetchInterval: 5_000,
  });
}

export function useSessionDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...DISCOVERY_KEY, "session", id],
    queryFn: () => discoveryApi.sessions.get(id!),
    enabled: id != null,
    refetchInterval: 5_000,
  });
}

export function useSessionFindings(id: number | undefined) {
  return useQuery({
    queryKey: [...DISCOVERY_KEY, "findings", id],
    queryFn: () => discoveryApi.sessions.findings(id!),
    enabled: id != null,
  });
}

export function useRunSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: SessionRequest) => discoveryApi.sessions.run(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: DISCOVERY_KEY }),
  });
}

export function useApplyFinding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => discoveryApi.findings.applyOne(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: DISCOVERY_KEY }),
  });
}

export function useApplyBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[]) => discoveryApi.findings.applyBatch(ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: DISCOVERY_KEY }),
  });
}

export function useIgnoreFinding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => discoveryApi.findings.ignore(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: DISCOVERY_KEY }),
  });
}

export function useCredentialList() {
  return useQuery({
    queryKey: [...DISCOVERY_KEY, "credentials"],
    queryFn: () => discoveryApi.credentials.list(),
  });
}

export function useCreateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CredentialRequest) => discoveryApi.credentials.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...DISCOVERY_KEY, "credentials"] }),
  });
}

export function useUpdateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: CredentialRequest }) =>
      discoveryApi.credentials.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...DISCOVERY_KEY, "credentials"] }),
  });
}

export function useDeleteCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => discoveryApi.credentials.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...DISCOVERY_KEY, "credentials"] }),
  });
}
