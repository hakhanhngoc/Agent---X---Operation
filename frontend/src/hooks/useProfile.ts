import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "@/lib/api/auth";
import type { UserDetail } from "@/lib/api/users";

const PROFILE_KEY = ["me"] as const;

export function useMyProfile() {
  return useQuery({
    queryKey: PROFILE_KEY,
    queryFn: async () => (await authApi.getMyProfile()) as UserDetail,
  });
}

export function useBeginMfa() {
  return useMutation({ mutationFn: () => authApi.beginMfa() });
}

export function useConfirmMfa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (otpCode: string) => authApi.confirmMfa(otpCode),
    onSuccess: () => qc.invalidateQueries({ queryKey: PROFILE_KEY }),
  });
}

export function useDisableMfa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ password, otpCode }: { password: string; otpCode: string }) =>
      authApi.disableMfa(password, otpCode),
    onSuccess: () => qc.invalidateQueries({ queryKey: PROFILE_KEY }),
  });
}
