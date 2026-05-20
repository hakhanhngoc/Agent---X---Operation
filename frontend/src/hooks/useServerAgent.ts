import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { serverAgentApi, type ChatRequest } from "@/lib/api/serverAgent";
import type { ServerInput } from "@/types/serverAgent";

export function useServerAgentHistory(limit = 20) {
  return useQuery({
    queryKey: ["serverAgent", "history", limit],
    queryFn: () => serverAgentApi.history(limit),
    refetchOnWindowFocus: false,
  });
}

export function useServerAgentHistoryItem(id: string | undefined) {
  return useQuery({
    queryKey: ["serverAgent", "history", "item", id],
    queryFn: () => serverAgentApi.getHistoryItem(id!),
    enabled: Boolean(id),
  });
}

export function useRunServerAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ServerInput) => serverAgentApi.check(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["serverAgent", "history"] });
    },
  });
}

export function useDeleteHistoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => serverAgentApi.deleteHistoryItem(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["serverAgent", "history"] });
    },
  });
}

export function useServerAgentHealth() {
  return useQuery({
    queryKey: ["serverAgent", "healthz"],
    queryFn: () => serverAgentApi.health(),
    refetchInterval: 60_000,
    retry: false,
  });
}

export function useServerAgentChat() {
  return useMutation({
    mutationFn: (req: ChatRequest) => serverAgentApi.chat(req),
  });
}
