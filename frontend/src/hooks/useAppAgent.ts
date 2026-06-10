import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { appAgentApi } from "@/lib/api/appAgent";

const KEY = ["appAgent"] as const;

export function useAppAgentHealth() {
  return useQuery({
    queryKey: [...KEY, "service-health"],
    queryFn: appAgentApi.serviceHealth,
    // Poll mỗi 15s để cập nhật agent on/off
    refetchInterval: 15_000,
    retry: false,
  });
}

export function useAppAgentHistory(limit = 50) {
  return useQuery({
    queryKey: [...KEY, "history", limit],
    queryFn: () => appAgentApi.history(limit),
  });
}

export function useDeleteAppHistoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => appAgentApi.deleteHistoryItem(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, "history"] }),
  });
}
