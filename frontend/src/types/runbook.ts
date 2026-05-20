export interface Runbook {
  id: number;
  code: string;
  title: string;
  body: string | null;
  tags: string[];
  appliesToResourceType: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RunbookRequest {
  code: string;
  title: string;
  body: string;
  tags?: string[];
  appliesToResourceType?: string;
}
