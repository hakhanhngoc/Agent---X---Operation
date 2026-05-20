import { useQuery } from "@tanstack/react-query";
import { relationshipApi } from "@/lib/api/relationships";

export function useGraph(
  ciId: number | undefined,
  depth: number,
  direction: "BOTH" | "OUTGOING" | "INCOMING"
) {
  return useQuery({
    queryKey: ["relationships", "graph", ciId, depth, direction],
    queryFn: () => relationshipApi.graph(ciId!, depth, direction),
    enabled: ciId != null,
  });
}

export function useCiRelationships(ciId: number | undefined, outgoing: boolean) {
  return useQuery({
    queryKey: ["relationships", "ci", ciId, outgoing],
    queryFn: () => relationshipApi.byCi(ciId!, outgoing),
    enabled: ciId != null,
  });
}
