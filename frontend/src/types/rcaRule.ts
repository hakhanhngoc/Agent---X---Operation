export type RcaStrategy = "SELF" | "UPSTREAM" | "DOWNSTREAM" | "TAG_MATCH" | "SAME_DC";

export interface RcaRule {
  id: number;
  code: string;
  name: string;
  description: string | null;
  enabled: boolean;
  priority: number;
  whenEventType: string | null;
  whenSeverity: string | null;
  whenResourceType: string | null;
  whenTag: string | null;
  thenSuspectStrategy: RcaStrategy;
  thenWeight: number;
  thenMaxDepth: number;
  thenRunbookId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface RcaRuleRequest {
  code: string;
  name: string;
  description?: string;
  enabled?: boolean;
  priority?: number;
  whenEventType?: string;
  whenSeverity?: string;
  whenResourceType?: string;
  whenTag?: string;
  thenSuspectStrategy: RcaStrategy;
  thenWeight?: number;
  thenMaxDepth?: number;
  thenRunbookId?: number;
}
