export type CiStatusCode =
  | "PLANNED" | "PROCURED" | "IN_USE" | "MAINTENANCE" | "RETIRED" | "DISPOSED";

export interface LifecycleEvent {
  id: number;
  ciId: number;
  fromStatus: CiStatusCode | null;
  toStatus: CiStatusCode;
  reason: string | null;
  occurredAt: string;
  occurredBy: number | null;
  metadata: Record<string, unknown>;
}

export interface LifecycleTransitionRequest {
  toStatus: CiStatusCode;
  reason?: string;
  force?: boolean;
}
