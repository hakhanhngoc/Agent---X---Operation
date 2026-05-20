import { apiClient } from "./client";

export type RelationshipType = "RUNS_ON" | "CONNECTS_TO" | "DEPENDS_ON" | "HOSTS" | "USES";

export interface RelationshipResponse {
  id: number;
  sourceCiId: number;
  targetCiId: number;
  relationshipType: RelationshipType;
  description: string | null;
  createdAt: string;
  createdBy: number | null;
}

export interface RelationshipRequest {
  sourceCiId: number;
  targetCiId: number;
  relationshipType: RelationshipType;
  description?: string;
}

export interface GraphNode {
  id: number;
  code: string;
  name: string;
  resourceType: "server" | "database" | "application" | string;
  status: string | null;
  environment: string | null;
  depth: number;
}

export interface GraphEdge {
  id: number;
  source: number;
  target: number;
  relationshipType: RelationshipType;
}

export interface GraphResponse {
  rootId: number;
  depth: number;
  direction: "BOTH" | "OUTGOING" | "INCOMING";
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ImpactNode {
  ciId: number;
  depth: number;
  code: string | null;
  name: string | null;
  resourceType: string | null;
}

const BASE = "/inventory/relationships";

export const relationshipApi = {
  create: async (req: RelationshipRequest) => {
    const { data } = await apiClient.post<RelationshipResponse>(BASE, req);
    return data;
  },
  remove: async (id: number) => {
    await apiClient.delete(`${BASE}/${id}`);
  },
  byCi: async (ciId: number, outgoing = true) => {
    const { data } = await apiClient.get<RelationshipResponse[]>(
      `${BASE}/ci/${ciId}?outgoing=${outgoing}`
    );
    return data;
  },
  graph: async (ciId: number, depth: number, direction: "BOTH" | "OUTGOING" | "INCOMING") => {
    const params = new URLSearchParams({ depth: String(depth), direction });
    const { data } = await apiClient.get<GraphResponse>(`${BASE}/graph/${ciId}?${params}`);
    return data;
  },
  impact: async (ciId: number) => {
    const { data } = await apiClient.get<ImpactNode[]>(`${BASE}/impact/${ciId}`);
    return data;
  },
};
