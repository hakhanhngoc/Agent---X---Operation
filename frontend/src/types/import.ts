export interface ImportError {
  rowNum: number;
  column: string | null;
  messageKey: string;
  args: unknown[];
}

export interface ImportResult {
  jobId: number;
  resourceType: string;
  status: "SUCCESS" | "FAILED";
  totalRows: number;
  successCount: number;
  errorCount: number;
  errors: ImportError[];
}
