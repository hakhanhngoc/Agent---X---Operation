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
  // ── Deployment identity (V15 + V16) ── 4-key Inventory Discovery match
  host?: string;
  port?: number;
  installPath?: string;
  containerName?: string;
  // ── Health check (V17) ── profile + JSONB config cho Application Agent probe
  healthCheckProfile?: string;
  healthCheckConfig?: Record<string, unknown>;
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

// ---------- Server Probe (button "Lấy cấu hình tự động") ----------
export interface ServerProbeRequest {
  ip: string;
  sshPort?: number;
  sshUsername: string;
  sshAuthMethod?: "PASSWORD" | "SSH_KEY";
  sshPassword?: string;
  sshKeyPath?: string;
}

// Field naming khớp với Python pydantic model (snake_case) — không đổi vì BE
// proxy thuần JSON, snake_case là kết quả của FastAPI serialize trực tiếp.
export interface ServerProbeResult {
  hostname?: string;
  fqdn?: string;
  os_name?: string;
  os_version?: string;
  cpu_cores?: number;
  ram_gb?: number;
  disk_total_gb?: number;
  manufacturer?: string;
  model?: string;
  serial_number?: string;
  mac_address?: string;
  ip_public?: string;
  server_type?: "PHYSICAL" | "VM" | "CONTAINER_HOST";
  warnings?: string[];
}

// ---------- Database probe (auto-fetch config) ----------
export interface DatabaseProbeRequest {
  engine: "POSTGRESQL" | "MYSQL" | "MARIADB" | "ORACLE";
  host: string;
  port?: number;
  database?: string;
  username: string;
  password: string;
  serviceName?: string;   // Oracle only
  sid?: string;           // Oracle only
}

// ---------- Server App Scan (cho form Application CI) ----------
export interface DiscoveredApp {
  name: string;             // Friendly name: "Nginx", "PostgreSQL", "Docker"
  kind: string;             // WEB / DATABASE / CACHE / MESSAGING / CONTAINER / MIDDLEWARE / MONITORING / DEVOPS / SEARCH / OTHER
  service_name: string;     // Raw systemd / Windows service name
  version?: string;
  description?: string;
  /** Port nghe socket TCP — best-effort từ scan (ss/netstat + PID lookup).
   *  Null = scan không lấy được. BE dùng port để match với CiDatabase.port. */
  port?: number;
  /** Install path / exec path — Sprint B sẽ populate cho non-DATABASE app. Null ở Sprint A. */
  install_path?: string;
  /** Tên Docker container — chỉ set khi kind=CONTAINER. Field thứ 4 của match identity
   *  phân biệt nhiều container cùng (host, port, install_path) khác container name. */
  container_name?: string;
}

export interface AppScanResult {
  server_ip: string;
  os: "linux" | "windows";
  apps: DiscoveredApp[];
  warnings?: string[];
}

/** Match result cho 1 DiscoveredApp với CI có sẵn trong CMDB.
 *  Tất cả field nullable: nếu ciId null → không match → cho user "Tạo mới".
 *  Nếu có → hiển thị "Xem chi tiết" link tới viewUrl. */
export interface DiscoveryMatch {
  ciId: number | null;
  ciType: string | null;     // "DATABASE" | "APPLICATION" (Sprint A: chỉ DATABASE)
  code: string | null;
  name: string | null;
  viewUrl: string | null;
}

export interface DiscoveryMatchResponse {
  matches: DiscoveryMatch[];  // align theo index với apps gửi đi
}

// ---------- Docker deep inspect (View detail) ----------
export interface DockerSystemInfo {
  daemon_running: boolean;
  docker_version?: string;
  api_version?: string;
  storage_driver?: string;
  cgroup_driver?: string;
  kernel_version?: string;
  operating_system?: string;
  server_arch?: string;
  total_containers?: number;
  running_containers?: number;
  paused_containers?: number;
  stopped_containers?: number;
  images_count?: number;
  daemon_config_json?: string;
  df_summary?: { rows?: Array<Record<string, unknown>> } | null;
}

export interface DockerImageInfo {
  id: string;
  repository?: string;
  tag?: string;
  size?: string;
  created?: string;
  dangling: boolean;
}

export interface DockerNetworkInfo {
  id: string;
  name: string;
  driver: string;
  scope: string;
  subnet?: string;
  gateway?: string;
  container_count: number;
  container_ids: string[];
}

export interface DockerVolumeInfo {
  name: string;
  driver: string;
  mountpoint?: string;
}

export interface DockerSecurityInfo {
  ssh_user?: string;
  user_groups: string[];
  in_docker_group: boolean;
  socket_path: string;
  socket_perms?: string;
  rootless: boolean;
}

export interface DockerPortBinding {
  container_port: string;
  host_port?: string;
  host_ip?: string;
}

export interface DockerMount {
  type?: string;
  name?: string;            // volume name (chỉ có với type="volume")
  source?: string;          // với type=volume: mountpoint; với type=bind: host path
  destination?: string;
  mode?: string;
  rw?: boolean;
}

export interface DockerContainerNetwork {
  name: string;
  ip?: string;
  gateway?: string;
  mac?: string;
}

export interface DockerContainerDetail {
  id: string;
  name: string;
  image: string;
  image_id?: string;
  status?: string;
  state?: string;
  created?: string;
  started_at?: string;
  restart_policy?: string;
  restart_count?: number;
  ports: DockerPortBinding[];
  mounts: DockerMount[];
  networks: DockerContainerNetwork[];
  env: string[];
  labels: Record<string, string>;
  health_status?: string;
  cpu_limit_nano?: number;
  mem_limit_bytes?: number;
  cpu_usage_percent?: number;
  mem_usage_str?: string;
  recent_logs: string[];
}

export interface ComposeInfo {
  project_name?: string;
  service?: string;
  config_files: string[];
  working_dir?: string;
}

export interface DockerDetailResult {
  server_ip: string;
  system: DockerSystemInfo;
  images: DockerImageInfo[];
  networks: DockerNetworkInfo[];
  volumes: DockerVolumeInfo[];
  security: DockerSecurityInfo;
  container?: DockerContainerDetail | null;
  compose?: ComposeInfo | null;
  warnings?: string[];
}

export interface DatabaseProbeResult {
  engine?: string;
  engine_version?: string;
  edition?: string;
  db_name?: string;
  instance_name?: string;
  topology_hint?: string;     // pg_standalone / mysql_master_slave / oracle_dataguard...
  cluster_role?: string;      // primary / replica / dg_primary / galera_node...
  db_full_version?: string;
  warnings?: string[];
}
