import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { redisAgentApi } from "@/lib/api/redisAgent";

const KEY = ["redisAgent"] as const;

export function useRedisAgentHealth() {
  return useQuery({
    queryKey: [...KEY, "service-health"],
    queryFn: redisAgentApi.serviceHealth,
    refetchInterval: 15_000,
    retry: false,
  });
}

export function useRedisAgentHistory(limit = 50) {
  return useQuery({
    queryKey: [...KEY, "history", limit],
    queryFn: () => redisAgentApi.history(limit),
  });
}

export function useDeleteRedisHistoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => redisAgentApi.deleteHistoryItem(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, "history"] }),
  });
}
