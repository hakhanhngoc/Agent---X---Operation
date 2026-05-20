import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dbAgentApi } from "@/lib/api/dbAgent";

const KEYS = {
  health: ["db-agent", "health"] as const,
  history: (limit: number) => ["db-agent", "history", limit] as const,
  item: (id: string) => ["db-agent", "history", id] as const,
};

export function useDbAgentHealth() {
  return useQuery({
    queryKey: KEYS.health,
    queryFn: dbAgentApi.health,
    refetchInterval: 30_000,
    retry: false,
  });
}

export function useDbAgentHistory(limit = 20) {
  return useQuery({
    queryKey: KEYS.history(limit),
    queryFn: () => dbAgentApi.listHistory(limit),
  });
}

export function useDeleteDbHistoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => dbAgentApi.deleteHistoryItem(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["db-agent", "history"] });
    },
  });
}
