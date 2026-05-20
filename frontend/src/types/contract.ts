export type ContractType =
  | "WARRANTY" | "SUPPORT" | "MAINTENANCE" | "LEASE" | "SLA" | "LICENSE" | "OTHER";

export type ContractStatus = "DRAFT" | "ACTIVE" | "EXPIRED" | "TERMINATED";

export interface CiLinkSummary {
  id: number;
  code: string;
  name: string;
  resourceType: string;
}

export interface Contract {
  id: number;
  code: string;
  title: string;
  vendor: string;
  vendorContact: string | null;
  contractNo: string | null;
  contractType: ContractType;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  renewalNoticeDays: number;
  value: number | null;
  currency: string;
  paymentTerms: string | null;
  attachmentUrl: string | null;
  notes: string | null;
  ownerId: number | null;
  status: ContractStatus;
  daysUntilExpiry: number;
  linkedCis: CiLinkSummary[];
}

export interface ContractRequest {
  code: string;
  title: string;
  vendor: string;
  vendorContact?: string;
  contractNo?: string;
  contractType: ContractType;
  startDate: string;
  endDate: string;
  autoRenew?: boolean;
  renewalNoticeDays?: number;
  value?: number;
  currency?: string;
  paymentTerms?: string;
  attachmentUrl?: string;
  notes?: string;
  ownerId?: number;
  status?: ContractStatus;
  linkedCiIds?: number[];
}

export interface ContractSearchFilter {
  q?: string;
  vendor?: string;
  types?: ContractType[];
  statuses?: ContractStatus[];
  ownerId?: number;
  ciId?: number;
  expiringWithinDays?: number;
}
