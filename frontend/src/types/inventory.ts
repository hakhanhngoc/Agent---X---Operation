export type CiStatus = "PLANNED" | "PROCURED" | "IN_USE" | "MAINTENANCE" | "RETIRED" | "DISPOSED";
export type Environment = "PROD" | "STAGING" | "DEV" | "TEST";
export type BusinessCriticality = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type ServerType = "PHYSICAL" | "VM" | "CONTAINER_HOST";
export type DiskType = "SSD" | "HDD" | "NVMe" | "MIXED";

export interface CiSearchFilter {
  q?: string;
  statuses?: CiStatus[];
  environments?: Environment[];
  criticality?: BusinessCriticality[];
  ownerId?: number;
  tags?: string[];
}

export interface CiServerBase {
  code: string;
  name: string;
  description?: string;
  status?: CiStatus;
  environment?: Environment;
  businessCriticality?: BusinessCriticality;
  technicalOwnerId?: number;
  businessOwnerId?: number;
  vendor?: string;
  vendorContact?: string;
  goLiveDate?: string;
  warrantyExpiryDate?: string;
  costMonthly?: number;
  extraAttributes?: Record<string, unknown>;
  tags?: string[];

  hostname: string;
  fqdn?: string;
  ipPrivate?: string;
  ipPublic?: string;
  macAddress?: string;
  serverType?: ServerType;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  cpuCores?: number;
  cpuModel?: string;
  ramGb?: number;
  diskTotalGb?: number;
  diskType?: DiskType;
  osName?: string;
  osVersion?: string;
  kernelVersion?: string;
  architecture?: string;
  hypervisor?: string;
  clusterName?: string;
  datacenter?: string;
  rack?: string;
  rackUnit?: number;
  patchLevel?: string;
  installDate?: string;

  // SSH credentials for Server Health Check Agent (V12)
  sshPort?: number;
  sshUsername?: string;
  sshAuthMethod?: "SSH_KEY" | "PASSWORD";
  sshKeyPath?: string;
}

export interface CiServer extends CiServerBase {
  id: number;
  // Health check flags từ BE — password không return, chỉ flag
  hasSshPassword: boolean;
  healthCheckConfigured: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

// Request KHÁC CiServerBase ở field password (string raw) — Response không có password.
export type CiServerCreateRequest = CiServerBase & { sshPassword?: string };
export type CiServerUpdateRequest = Partial<CiServerBase> & { sshPassword?: string };

// ---------- Database ----------
export type DbEngine = "ORACLE" | "MYSQL" | "MARIADB" | "POSTGRESQL" | "SQLITE" | "SQL_SERVER" | "MONGODB" | "REDIS";

export interface CiDatabaseBase {
  code: string;
  name: string;
  description?: string;
  status?: CiStatus;
  environment?: Environment;
  businessCriticality?: BusinessCriticality;
  technicalOwnerId?: number;
  businessOwnerId?: number;
  vendor?: string;
  vendorContact?: string;
  goLiveDate?: string;
  warrantyExpiryDate?: string;
  costMonthly?: number;
  extraAttributes?: Record<string, unknown>;
  tags?: string[];

  dbName: string;
  instanceName?: string;
  engine: DbEngine;
  engineVersion?: string;
  edition?: string;
  host?: string;
  port?: number;
  deploymentModel?: string;
  storageEngine?: string;
  currentSizeGb?: number;
  maxSizeGb?: number;
  authMethod?: string;
  connectionStringTemplate?: string;
  encryptionAtRest?: boolean;
  encryptionInTransit?: boolean;
  backupSchedule?: string;
  retentionDays?: number;
  rpoMinutes?: number;
  rtoMinutes?: number;
  vaultSecretPath?: string;

  // Health check fields (V13). Password gửi plaintext; BE encrypt trước khi lưu.
  dbMonitoringUsername?: string;
  dbMonitoringPassword?: string;
  dbTopology?: string;
  dbClusterName?: string;
  dbRoleInCluster?: string;
  dbExpectedClusterSize?: number;
}

export interface CiDatabase extends CiDatabaseBase {
  id: number;
  createdAt: string;
  updatedAt: string;
  version: number;
  // Response-only — không bao giờ trả password ra ngoài, chỉ flag boolean.
  hasDbMonitoringPassword?: boolean;
  healthCheckConfigured?: boolean;
}

export type CiDatabaseRequest = CiDatabaseBase;

// ---------- Application ----------
export type AppType = "WEB" | "MOBILE" | "DESKTOP" | "MICROSERVICE" | "BATCH_JOB";
export type LicenseType = "PER_USER" | "PER_CORE" | "SUBSCRIPTION" | "PERPETUAL";

export interface CiApplicationBase {
  code: string;
  name: string;
  description?: string;
  status?: CiStatus;
  environment?: Environment;
  businessCriticality?: BusinessCriticality;
  technicalOwnerId?: number;
  businessOwnerId?: number;
  vendor?: string;
  vendorContact?: string;
  goLiveDate?: string;
  warrantyExpiryDate?: string;
  costMonthly?: number;
  extraAttributes?: Record<string, unknown>;
  tags?: string[];

  appName: string;
  version?: string;
  appType?: AppType;
  url?: string;
  techStack?: string;
  framework?: string;
  repositoryUrl?: string;
  cicdPipelineUrl?: string;
  userCount?: number;
  slaUptimePercent?: number;
  licenseType?: LicenseType;
  licenseCount?: number;
  licenseExpiryDate?: string;
  licenseCost?: number;
  department?: string;
}

export interface CiApplication extends CiApplicationBase {
  id: number;
  createdAt: string;
  updatedAt: string;
  // BE serializes JPA optimistic-lock version as `version_` to avoid collision
  // with the application's semantic version field (`version: string`).
  version_: number;
}

export type CiApplicationRequest = CiApplicationBase;

// ---------- Phase 2: Network Device ----------
export type NetworkDeviceType = "SWITCH" | "ROUTER" | "FIREWALL" | "LOAD_BALANCER" | "AP" | "MODEM" | "GATEWAY" | "VPN" | "IDS_IPS";

interface CiBase {
  code: string;
  name: string;
  description?: string;
  status?: CiStatus;
  environment?: Environment;
  businessCriticality?: BusinessCriticality;
  technicalOwnerId?: number;
  businessOwnerId?: number;
  vendor?: string;
  vendorContact?: string;
  goLiveDate?: string;
  warrantyExpiryDate?: string;
  costMonthly?: number;
  extraAttributes?: Record<string, unknown>;
  tags?: string[];
}

export interface CiNetworkDeviceBase extends CiBase {
  deviceType: NetworkDeviceType;
  model?: string;
  serialNumber?: string;
  mgmtIp?: string;
  mgmtVlan?: number;
  portCount?: number;
  firmwareVersion?: string;
  licenseTier?: string;
  location?: string;
  rack?: string;
  rackUnit?: number;
  powerWatts?: number;
  installDate?: string;
}
export interface CiNetworkDevice extends CiNetworkDeviceBase {
  id: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}
export type CiNetworkDeviceRequest = CiNetworkDeviceBase;

// ---------- Phase 2: Storage ----------
export type StorageType = "SAN" | "NAS" | "OBJECT" | "DAS" | "BLOCK" | "FILE";

export interface CiStorageBase extends CiBase {
  storageType: StorageType;
  model?: string;
  serialNumber?: string;
  capacityTb?: number;
  usedTb?: number;
  protocol?: string;
  raidLevel?: string;
  iopsMax?: number;
  throughputMbps?: number;
  mgmtUrl?: string;
  location?: string;
  installDate?: string;
}
export interface CiStorage extends CiStorageBase {
  id: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}
export type CiStorageRequest = CiStorageBase;

// ---------- Phase 2: SSL Certificate ----------
export interface CiSslCertificateBase extends CiBase {
  commonName: string;
  san?: string;
  sanCount?: number;
  issuer?: string;
  serialNumber?: string;
  fingerprintSha256?: string;
  validFrom?: string;
  validTo: string;
  keyAlgorithm?: string;
  keySize?: number;
  signatureAlgorithm?: string;
  certChainUrl?: string;
  autoRenew?: boolean;
  renewalProvider?: string;
}
export interface CiSslCertificate extends CiSslCertificateBase {
  id: number;
  daysUntilExpiry?: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}
export type CiSslCertificateRequest = CiSslCertificateBase;

// ---------- Phase 2: Software License ----------
export type SoftwareLicenseType = "PERPETUAL" | "SUBSCRIPTION" | "CONCURRENT" | "NAMED_USER" | "SITE" | "OEM" | "TRIAL";

export interface CiSoftwareLicenseBase extends CiBase {
  product: string;
  licenseType: SoftwareLicenseType;
  licenseKey?: string;
  publisher?: string;
  seatsTotal?: number;
  seatsUsed?: number;
  purchaseDate?: string;
  activationDate?: string;
  expiryDate?: string;
  renewalDate?: string;
  costTotal?: number;
  costCurrency?: string;
  contractNumber?: string;
  supportContact?: string;
}
export interface CiSoftwareLicense extends CiSoftwareLicenseBase {
  id: number;
  seatsAvailable?: number;
  daysUntilExpiry?: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}
export type CiSoftwareLicenseRequest = CiSoftwareLicenseBase;

// ---------- Phase 2: Cloud Resource ----------
export type CloudProvider = "AWS" | "AZURE" | "GCP" | "OCI" | "FPT_CLOUD" | "VIETTEL_CLOUD" | "VNG_CLOUD";

export interface CiCloudResourceBase extends CiBase {
  provider: CloudProvider;
  resourceKind: string;
  region?: string;
  accountId?: string;
  resourceId?: string;
  instanceType?: string;
  state?: string;
  costCurrency?: string;
  tagsJson?: Record<string, unknown>;
  lastSyncedAt?: string;
}
export interface CiCloudResource extends CiCloudResourceBase {
  id: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}
export type CiCloudResourceRequest = CiCloudResourceBase;
