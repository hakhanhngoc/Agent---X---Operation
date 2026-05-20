import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { lifecycleApi } from "@/lib/api/lifecycle";
import type { LifecycleTransitionRequest } from "@/types/lifecycle";

export const LIFECYCLE_KEY = ["lifecycle"] as const;

export function useLifecycleHistory(ciId: number | undefined) {
  return useQuery({
    queryKey: [...LIFECYCLE_KEY, "history", ciId],
    queryFn: () => lifecycleApi.history(ciId!),
    enabled: ciId != null,
  });
}

export function useNextStates(ciId: number | undefined) {
  return useQuery({
    queryKey: [...LIFECYCLE_KEY, "next", ciId],
    queryFn: () => lifecycleApi.nextStates(ciId!),
    enabled: ciId != null,
  });
}

export function useTransition(ciId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: LifecycleTransitionRequest) => lifecycleApi.transition(ciId, req),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...LIFECYCLE_KEY] });
      // Invalidate all CI-type detail caches so status badge refreshes
      qc.invalidateQueries({ queryKey: ["servers"] });
      qc.invalidateQueries({ queryKey: ["databases"] });
      qc.invalidateQueries({ queryKey: ["applications"] });
      qc.invalidateQueries({ queryKey: ["networkDevices"] });
      qc.invalidateQueries({ queryKey: ["storage"] });
      qc.invalidateQueries({ queryKey: ["sslCertificates"] });
      qc.invalidateQueries({ queryKey: ["softwareLicenses"] });
      qc.invalidateQueries({ queryKey: ["cloudResources"] });
    },
  });
}
