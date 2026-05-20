import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authProvidersApi } from "@/lib/api/authProviders";
import type { AuthProviderRequest } from "@/types/authProvider";

export const AUTH_PROVIDER_KEY = ["auth-providers"] as const;

export function useAuthProviderList() {
  return useQuery({ queryKey: [...AUTH_PROVIDER_KEY, "list"], queryFn: () => authProvidersApi.list() });
}

export function useAuthProviderDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...AUTH_PROVIDER_KEY, "detail", id],
    queryFn: () => authProvidersApi.get(id!),
    enabled: id != null,
  });
}

export function useCreateAuthProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: AuthProviderRequest) => authProvidersApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: AUTH_PROVIDER_KEY }),
  });
}

export function useUpdateAuthProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: AuthProviderRequest }) =>
      authProvidersApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: AUTH_PROVIDER_KEY }),
  });
}

export function useDeleteAuthProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => authProvidersApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: AUTH_PROVIDER_KEY }),
  });
}

export function useTestAuthProvider() {
  return useMutation({
    mutationFn: (id: number) => authProvidersApi.test(id),
  });
}
