/**
 * Service Inventory (TMF638-lite).
 * Mô hình: Customer → Product → CFS → RFS → Resource (CI).
 */

export type ServiceType = "CFS" | "RFS";
export type ServiceState = "PLANNED" | "DESIGNED" | "RESERVED" | "ACTIVE" | "SUSPENDED" | "TERMINATED";
export type ServiceCriticality = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type ServiceHealthStatus = "UP" | "DEGRADED" | "OUTAGE" | "UNKNOWN";
export type ServiceLinkRole = "HOSTS" | "USES" | "DEPENDS_ON" | "PROVIDES";
export type ServiceRelationType = "COMPOSED_OF" | "DEPENDS_ON";

// ---------- Specification ----------
export interface ServiceSpecification {
  id: number;
  code: string;
  name: string;
  description?: string;
  specType: ServiceType;
  category?: string;
  versionLabel?: string;
  isBundle?: boolean;
  characteristicsSchema?: Record<string, unknown>;
  defaultSlaTargetPct?: number;
  isActive?: boolean;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
  version?: number;
}

export interface ServiceSpecificationRequest {
  code: string;
  name: string;
  description?: string;
  specType: ServiceType;
  category?: string;
  versionLabel?: string;
  isBundle?: boolean;
  characteristicsSchema?: Record<string, unknown>;
  defaultSlaTargetPct?: number;
  isActive?: boolean;
  tags?: string[];
}

// ---------- Service Instance ----------
export interface ServiceInstance {
  id: number;
  code: string;
  name: string;
  description?: string;
  serviceType: ServiceType;
  state: ServiceState;
  specificationId?: number;
  specificationCode?: string;
  customerName?: string;
  customerRef?: string;
  businessCriticality?: ServiceCriticality;
  slaTargetPct?: number;
  slaCurrentPct?: number;
  healthStatus: ServiceHealthStatus;
  startDate?: string;
  endDate?: string;
  technicalOwnerId?: number;
  businessOwnerId?: number;
  characteristics?: Record<string, unknown>;
  tags?: string[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  version?: number;
}

export interface ServiceRequest {
  code: string;
  name: string;
  description?: string;
  serviceType: ServiceType;
  specificationId?: number;
  customerName?: string;
  customerRef?: string;
  businessCriticality?: ServiceCriticality;
  slaTargetPct?: number;
  startDate?: string;
  endDate?: string;
  technicalOwnerId?: number;
  businessOwnerId?: number;
  characteristics?: Record<string, unknown>;
  tags?: string[];
  notes?: string;
}

export interface ServiceSearchFilter {
  q?: string;
  types?: ServiceType[];
  states?: ServiceState[];
  criticalities?: ServiceCriticality[];
  healthStatuses?: ServiceHealthStatus[];
  customer?: string;
  ciId?: number;
  specificationId?: number;
}

// ---------- Links ----------
export interface ServiceCiLink {
  id: number;
  serviceId: number;
  ciId: number;
  ciCode?: string;
  ciName?: string;
  ciResourceType?: string;
  role: ServiceLinkRole;
  notes?: string;
  createdAt?: string;
}

export interface ServiceCiLinkRequest {
  ciId: number;
  role?: ServiceLinkRole;
  notes?: string;
}

export interface ServiceRelationshipRequest {
  childId: number;
  relationType?: ServiceRelationType;
}

// ---------- Tree ----------
export interface ServiceTreeNode {
  id: number;
  code: string;
  name: string;
  serviceType: ServiceType;
  state: ServiceState;
  healthStatus: ServiceHealthStatus;
  depth: number;
  children: ServiceTreeNode[];
}

// ---------- Transition ----------
export interface ServiceTransitionRequest {
  toState: ServiceState;
  reason?: string;
  force?: boolean;
}

export interface ServiceStateHistory {
  id: number;
  serviceId: number;
  fromState?: ServiceState;
  toState: ServiceState;
  reason?: string;
  occurredAt: string;
  occurredBy?: number;
  forced: boolean;
}

// ---------- Health + SLA ----------
export interface ServiceHealth {
  serviceId: number;
  overallStatus: ServiceHealthStatus;
  linkedCiCount: number;
  ciDownCount: number;
  ciDegradedCount: number;
  ciUnknownCount: number;
  ciHealth: ServiceCiHealthSummary[];
}

export interface ServiceCiHealthSummary {
  ciId: number;
  ciCode?: string;
  ciName?: string;
  status: string; // UP / DOWN / DEGRADED / UNKNOWN (BE serializes CI health enum)
}

export interface ServiceSlaHistory {
  id: number;
  serviceId: number;
  periodStart: string;
  periodEnd: string;
  uptimeSeconds: number;
  downtimeSeconds: number;
  slaActualPct: number;
  slaTargetPct?: number;
  breached: boolean;
  notes?: string;
}
