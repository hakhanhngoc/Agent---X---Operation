export type ProbeType = "SNMP_SCAN" | "SSH_PROBE" | "WINRM_PROBE" | "FILE_IMPORT" | "MANUAL_BATCH";
export type SessionStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";

export type FindingType = "SERVER" | "NETWORK_DEVICE" | "STORAGE" | "OTHER";
export type MatchStatus = "NEW" | "MATCHED" | "CONFLICTING" | "IGNORED";
export type ApplyAction = "CREATED" | "UPDATED" | "SKIPPED";

export type CredentialType = "SSH_PASSWORD" | "SSH_KEY" | "WINRM" | "SNMP_V2" | "SNMP_V3";

export interface DiscoverySession {
  id: number;
  name: string;
  probeType: ProbeType;
  targetScope: string | null;
  credentialId: number | null;
  status: SessionStatus;
  startedAt: string | null;
  completedAt: string | null;
  summary: Record<string, number>;
  errorMessage: string | null;
  triggeredBy: number | null;
  createdAt: string;
}

export interface DiscoveryFinding {
  id: number;
  sessionId: number;
  findingType: FindingType;
  hostname: string | null;
  fqdn: string | null;
  ip: string | null;
  mac: string | null;
  serialNumber: string | null;
  vendor: string | null;
  model: string | null;
  fingerprint: Record<string, unknown>;
  matchStatus: MatchStatus;
  matchedCiId: number | null;
  matchReason: string | null;
  applied: boolean;
  appliedAt: string | null;
  appliedBy: number | null;
  applyAction: ApplyAction | null;
  createdAt: string;
}

export interface SessionRequest {
  name: string;
  probeType: ProbeType;
  targetScope?: string;
  credentialId?: number;
  input?: unknown;
}

export interface DiscoveryCredential {
  id: number;
  name: string;
  credentialType: CredentialType;
  hasSecret: boolean;
  username: string | null;
  scopeCidr: string | null;
  scopeTag: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CredentialRequest {
  name: string;
  credentialType: CredentialType;
  secret?: string;
  username?: string;
  scopeCidr?: string;
  scopeTag?: string;
  enabled?: boolean;
}
