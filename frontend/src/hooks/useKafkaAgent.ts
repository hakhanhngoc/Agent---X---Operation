import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { kafkaAgentApi } from "@/lib/api/kafkaAgent";

const KEY = ["kafkaAgent"] as const;

export function useKafkaAgentHealth() {
  return useQuery({
    queryKey: [...KEY, "service-health"],
    queryFn: kafkaAgentApi.serviceHealth,
    refetchInterval: 15_000,
    retry: false,
  });
}

export function useKafkaAgentHistory(limit = 50) {
  return useQuery({
    queryKey: [...KEY, "history", limit],
    queryFn: () => kafkaAgentApi.history(limit),
  });
}

export function useDeleteKafkaHistoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => kafkaAgentApi.deleteHistoryItem(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, "history"] }),
  });
}
