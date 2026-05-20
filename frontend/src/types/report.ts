export type ReportStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";

export interface ReportTemplate {
  code: string;
  name: string;
}

export interface ReportRun {
  id: number;
  templateCode: string;
  name: string;
  parameters: Record<string, unknown>;
  status: ReportStatus;
  startedAt: string | null;
  completedAt: string | null;
  fileUrl: string | null;
  rowsCount: number | null;
  triggeredBy: number | null;
  errorMessage: string | null;
  createdAt: string;
}
