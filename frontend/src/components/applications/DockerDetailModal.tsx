import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  X, Loader2, Server, Box, Network, HardDrive, ShieldCheck, Container as ContainerIcon,
  Layers, Terminal, ChevronDown, ChevronRight, AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { serverApi } from "@/lib/api/inventory";
import type { DockerDetailResult } from "@/types/inventory";
import type { AxiosError } from "axios";
import type { ApiError } from "@/lib/auth/types";

interface Props {
  serverId: number;
  serverLabel: string;
  containerName?: string;     // null/undefined = mở từ Docker daemon (không có container cụ thể)
  onClose: () => void;
}

export function DockerDetailModal({ serverId, serverLabel, containerName, onClose }: Props) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DockerDetailResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    serverApi.dockerDetail(serverId, containerName).then(
      (res) => { if (!cancelled) { setData(res); setLoading(false); } },
      (err: AxiosError<ApiError>) => {
        if (cancelled) return;
        setError(err.response?.data?.message ?? err.message);
        setLoading(false);
      }
    );
    return () => { cancelled = true; };
  }, [serverId, containerName]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-lg shadow-2xl max-w-6xl w-full max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t("applications.docker_detail.title")}
              {containerName && <span className="ml-2 font-mono text-sm text-emerald-700">{containerName}</span>}
            </h2>
            <p className="text-xs text-slate-500">{serverLabel}</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {loading && (
            <div className="flex items-center justify-center py-12 text-slate-500">
              <Loader2 className="h-6 w-6 mr-2 animate-spin" />
              {t("applications.docker_detail.loading")}
            </div>
          )}
          {error && <Alert variant="destructive">{error}</Alert>}
          {data && <DetailBody data={data} t={t} containerName={containerName} />}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 flex justify-end shrink-0">
          <Button variant="outline" onClick={onClose}>{t("common.close")}</Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Body — render all 7 sections
// ============================================================================

function DetailBody({ data, t, containerName }: { data: DockerDetailResult; t: (k: string) => string; containerName?: string }) {
  const hasContainer = !!data.container;

  return (
    <>
      {data.warnings && data.warnings.length > 0 && (
        <Alert variant="warning">
          <div className="font-medium text-xs mb-1">{t("applications.docker_detail.warnings")}</div>
          <ul className="text-xs list-disc list-inside">
            {data.warnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </Alert>
      )}

      {/* 1. System */}
      <Section title={t("applications.docker_detail.section.system")} icon={Server} defaultOpen>
        <SystemSection sys={data.system} />
      </Section>

      {/* 2. Container — chỉ render khi user click trên 1 container cụ thể (không phải Docker daemon) */}
      {hasContainer && (
        <Section
          title={`${t("applications.docker_detail.section.container")} — ${data.container!.name}`}
          icon={ContainerIcon}
          defaultOpen
        >
          <ContainerSection c={data.container!} />
        </Section>
      )}
      {!hasContainer && containerName && (
        <Alert variant="warning">
          {t("applications.docker_detail.container_not_found")}: <code>{containerName}</code>
        </Alert>
      )}

      {/* 3. Images — khi xem 1 container cụ thể, chỉ show image của container đó */}
      {(() => {
        const imgs = hasContainer ? filterImagesForContainer(data.images, data.container!) : data.images;
        return (
          <Section
            title={`${t("applications.docker_detail.section.images")} (${imgs.length})`}
            icon={Box}
          >
            <ImagesSection imgs={imgs} />
          </Section>
        );
      })()}

      {/* 4. Networks — khi xem 1 container cụ thể, chỉ show network của container đó */}
      {(() => {
        const nets = hasContainer ? filterNetworksForContainer(data.networks, data.container!) : data.networks;
        return (
          <Section
            title={`${t("applications.docker_detail.section.networks")} (${nets.length})`}
            icon={Network}
          >
            <NetworksSection nets={nets} />
          </Section>
        );
      })()}

      {/* 5. Volumes — khi xem 1 container cụ thể, chỉ show volume mà container đó mount */}
      {(() => {
        const vols = hasContainer ? filterVolumesForContainer(data.volumes, data.container!) : data.volumes;
        return (
          <Section
            title={`${t("applications.docker_detail.section.volumes")} (${vols.length})`}
            icon={HardDrive}
          >
            <VolumesSection vols={vols} />
          </Section>
        );
      })()}

      {/* 6. Security */}
      <Section title={t("applications.docker_detail.section.security")} icon={ShieldCheck}>
        <SecuritySection sec={data.security} />
      </Section>

      {/* 7. Compose */}
      {data.compose && (
        <Section title={t("applications.docker_detail.section.compose")} icon={Layers}>
          <ComposeSection c={data.compose} />
        </Section>
      )}
    </>
  );
}

// ============================================================================
// Collapsible Section wrapper
// ============================================================================

function Section({
  title, icon: Icon, defaultOpen = false, children,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-slate-200 rounded-md overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-4 py-2 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800"
      >
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        <Icon className="h-4 w-4 text-slate-600" />
        <span>{title}</span>
      </button>
      {open && <div className="p-4 bg-white">{children}</div>}
    </div>
  );
}

// ============================================================================
// Section renderers
// ============================================================================

function SystemSection({ sys }: { sys: DockerDetailResult["system"] }) {
  return (
    <div className="space-y-3">
      <KvGrid>
        <Kv k="Daemon" v={
          <span className={sys.daemon_running ? "text-emerald-700 font-medium" : "text-red-700 font-medium"}>
            {sys.daemon_running ? "● running" : "○ not running"}
          </span>
        } />
        <Kv k="Docker version" v={sys.docker_version ?? "—"} mono />
        <Kv k="API version" v={sys.api_version ?? "—"} mono />
        <Kv k="Storage driver" v={sys.storage_driver ?? "—"} mono />
        <Kv k="Cgroup driver" v={sys.cgroup_driver ?? "—"} mono />
        <Kv k="Kernel" v={sys.kernel_version ?? "—"} mono />
        <Kv k="OS" v={sys.operating_system ?? "—"} />
        <Kv k="Arch" v={sys.server_arch ?? "—"} mono />
        <Kv k="Containers (total / run / paused / stopped)" v={
          `${sys.total_containers ?? "?"} / ${sys.running_containers ?? "?"} / ${sys.paused_containers ?? "?"} / ${sys.stopped_containers ?? "?"}`
        } mono />
        <Kv k="Images count" v={String(sys.images_count ?? "?")} mono />
      </KvGrid>

      {sys.df_summary?.rows && sys.df_summary.rows.length > 0 && (
        <div>
          <div className="text-xs font-medium text-slate-600 mb-1">docker system df</div>
          <DataTable
            cols={["Type", "Total", "Active", "Size", "Reclaimable"]}
            rows={sys.df_summary.rows.map((r) => [
              String(r.Type ?? r.type ?? ""),
              String(r.TotalCount ?? r.total ?? ""),
              String(r.Active ?? r.active ?? ""),
              String(r.Size ?? r.size ?? ""),
              String(r.Reclaimable ?? r.reclaimable ?? ""),
            ])}
          />
        </div>
      )}

      {sys.daemon_config_json && (
        <div>
          <div className="text-xs font-medium text-slate-600 mb-1">/etc/docker/daemon.json</div>
          <pre className="text-[11px] bg-slate-900 text-slate-100 p-3 rounded-md overflow-x-auto">{sys.daemon_config_json}</pre>
        </div>
      )}
    </div>
  );
}

function ContainerSection({ c }: { c: NonNullable<DockerDetailResult["container"]> }) {
  return (
    <div className="space-y-4">
      <KvGrid>
        <Kv k="ID" v={c.id} mono />
        <Kv k="Name" v={c.name} />
        <Kv k="Image" v={c.image} mono />
        <Kv k="State" v={
          <StatusBadge state={c.state ?? c.status ?? "unknown"} />
        } />
        <Kv k="Health" v={c.health_status ?? "—"} />
        <Kv k="Created" v={fmtTime(c.created)} />
        <Kv k="Started" v={fmtTime(c.started_at)} />
        <Kv k="Restart policy" v={`${c.restart_policy ?? "no"} (count: ${c.restart_count ?? 0})`} />
        <Kv k="CPU limit" v={c.cpu_limit_nano ? `${(c.cpu_limit_nano / 1e9).toFixed(2)} CPU` : "unlimited"} mono />
        <Kv k="Mem limit" v={c.mem_limit_bytes ? fmtBytes(c.mem_limit_bytes) : "unlimited"} mono />
        <Kv k="CPU usage" v={c.cpu_usage_percent !== undefined ? `${c.cpu_usage_percent.toFixed(2)}%` : "—"} mono />
        <Kv k="Mem usage" v={c.mem_usage_str ?? "—"} mono />
      </KvGrid>

      {c.ports.length > 0 && (
        <SubSection title="Ports (host → container)">
          <DataTable
            cols={["Container port", "Host IP", "Host port"]}
            rows={c.ports.map((p) => [p.container_port, p.host_ip ?? "—", p.host_port ?? "—"])}
          />
        </SubSection>
      )}

      {c.mounts.length > 0 && (
        <SubSection title="Mounts / Volumes">
          <DataTable
            cols={["Type", "Source", "Destination", "Mode", "RW"]}
            rows={c.mounts.map((m) => [m.type ?? "", m.source ?? "", m.destination ?? "", m.mode ?? "", m.rw ? "✓" : "ro"])}
          />
        </SubSection>
      )}

      {c.networks.length > 0 && (
        <SubSection title="Networks">
          <DataTable
            cols={["Network", "IP", "Gateway", "MAC"]}
            rows={c.networks.map((n) => [n.name, n.ip ?? "—", n.gateway ?? "—", n.mac ?? "—"])}
          />
        </SubSection>
      )}

      {c.env.length > 0 && (
        <SubSection title={`Environment variables (${c.env.length})`}>
          <pre className="text-[11px] bg-slate-50 p-3 rounded-md max-h-48 overflow-y-auto">
            {c.env.map((e, i) => <div key={i}>{e}</div>)}
          </pre>
        </SubSection>
      )}

      {Object.keys(c.labels).length > 0 && (
        <SubSection title={`Labels (${Object.keys(c.labels).length})`}>
          <pre className="text-[11px] bg-slate-50 p-3 rounded-md max-h-32 overflow-y-auto">
            {Object.entries(c.labels).map(([k, v]) => <div key={k}><span className="text-slate-500">{k}=</span>{v}</div>)}
          </pre>
        </SubSection>
      )}

      {c.recent_logs.length > 0 && (
        <SubSection title={
          <span className="flex items-center gap-1"><Terminal className="h-3.5 w-3.5" /> Recent logs (last {c.recent_logs.length} lines)</span>
        }>
          <pre className="text-[11px] bg-slate-900 text-slate-100 p-3 rounded-md max-h-64 overflow-y-auto whitespace-pre">
            {c.recent_logs.join("\n")}
          </pre>
        </SubSection>
      )}
    </div>
  );
}

function ImagesSection({ imgs }: { imgs: DockerDetailResult["images"] }) {
  if (imgs.length === 0) return <Empty />;
  return (
    <DataTable
      cols={["ID", "Repository", "Tag", "Size", "Created", "Dangling"]}
      rows={imgs.map((i) => [
        i.id, i.repository ?? "—", i.tag ?? "—", i.size ?? "—",
        i.created ?? "—",
        i.dangling ? <span className="text-amber-700">⚠ yes</span> : "",
      ])}
    />
  );
}

function NetworksSection({ nets }: { nets: DockerDetailResult["networks"] }) {
  if (nets.length === 0) return <Empty />;
  return (
    <DataTable
      cols={["Name", "Driver", "Scope", "Subnet", "Gateway", "Containers"]}
      rows={nets.map((n) => [n.name, n.driver, n.scope, n.subnet ?? "—", n.gateway ?? "—", String(n.container_count)])}
    />
  );
}

function VolumesSection({ vols }: { vols: DockerDetailResult["volumes"] }) {
  if (vols.length === 0) return <Empty />;
  return (
    <DataTable
      cols={["Name", "Driver", "Mountpoint"]}
      rows={vols.map((v) => [v.name, v.driver, v.mountpoint ?? "—"])}
    />
  );
}

function SecuritySection({ sec }: { sec: DockerDetailResult["security"] }) {
  return (
    <div className="space-y-3">
      <KvGrid>
        <Kv k="SSH user" v={sec.ssh_user ?? "—"} mono />
        <Kv k="User groups" v={sec.user_groups.join(" ") || "—"} mono />
        <Kv k="In 'docker' group" v={
          sec.in_docker_group
            ? <span className="text-emerald-700">✓ Yes</span>
            : <span className="text-amber-700 flex items-center gap-1"><AlertCircle className="h-3.5 w-3.5" /> No (cần sudo để chạy docker)</span>
        } />
        <Kv k="Rootless mode" v={sec.rootless ? "✓ Yes" : "No"} />
      </KvGrid>
      <div>
        <div className="text-xs font-medium text-slate-600 mb-1">Docker socket ({sec.socket_path})</div>
        <pre className="text-[11px] bg-slate-50 p-3 rounded-md font-mono">{sec.socket_perms ?? "(not accessible)"}</pre>
      </div>
    </div>
  );
}

function ComposeSection({ c }: { c: NonNullable<DockerDetailResult["compose"]> }) {
  return (
    <KvGrid>
      <Kv k="Project" v={c.project_name ?? "—"} mono />
      <Kv k="Service" v={c.service ?? "—"} mono />
      <Kv k="Working dir" v={c.working_dir ?? "—"} mono />
      <Kv k="Config files" v={
        c.config_files.length
          ? <ul className="text-[11px] font-mono">{c.config_files.map((f, i) => <li key={i}>{f}</li>)}</ul>
          : "—"
      } />
    </KvGrid>
  );
}

// ============================================================================
// Helpers
// ============================================================================

function KvGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm">{children}</div>;
}

function Kv({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline gap-2 border-b border-slate-100 pb-1">
      <span className="text-xs text-slate-500 shrink-0 min-w-[140px]">{k}</span>
      <span className={`text-slate-900 break-all ${mono ? "font-mono text-[12px]" : ""}`}>{v}</span>
    </div>
  );
}

function SubSection({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs font-medium text-slate-600 mb-1">{title}</div>
      {children}
    </div>
  );
}

function DataTable({ cols, rows }: { cols: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="text-[12px] w-full border border-slate-200">
        <thead className="bg-slate-50">
          <tr>
            {cols.map((c) => <th key={c} className="text-left px-2 py-1 font-medium text-slate-600 border-b">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="odd:bg-white even:bg-slate-50/40">
              {r.map((cell, j) => <td key={j} className="px-2 py-1 align-top font-mono text-[11px]">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Empty() {
  return <div className="text-xs text-slate-400 italic">(empty)</div>;
}

function StatusBadge({ state }: { state: string }) {
  const cls = state === "running"
    ? "bg-emerald-100 text-emerald-700"
    : state === "paused"
      ? "bg-amber-100 text-amber-700"
      : "bg-slate-100 text-slate-700";
  return <span className={`px-2 py-0.5 rounded text-xs font-medium ${cls}`}>{state}</span>;
}

function fmtTime(s: string | undefined): string {
  if (!s) return "—";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

function filterImagesForContainer(
  images: DockerDetailResult["images"],
  container: NonNullable<DockerDetailResult["container"]>,
): DockerDetailResult["images"] {
  const containerImgId = container.image_id?.replace(/^sha256:/, "") ?? "";
  const containerImgTag = container.image ?? "";

  const matched = images.filter((img) => {
    if (containerImgId && img.id) {
      const imgId = img.id.replace(/^sha256:/, "");
      if (imgId === containerImgId) return true;
      if (imgId.startsWith(containerImgId) || containerImgId.startsWith(imgId)) return true;
    }
    if (containerImgTag && img.repository) {
      const fullTag = img.tag ? `${img.repository}:${img.tag}` : img.repository;
      if (containerImgTag === fullTag || containerImgTag === img.repository) return true;
    }
    return false;
  });
  return matched.length > 0 ? matched : images;
}

function filterNetworksForContainer(
  networks: DockerDetailResult["networks"],
  container: NonNullable<DockerDetailResult["container"]>,
): DockerDetailResult["networks"] {
  const containerId = container.id;
  const containerNetNames = new Set(container.networks.map((n) => n.name));

  const matched = networks.filter((net) => {
    if (containerId && net.container_ids?.some((cid) => cid === containerId || cid.startsWith(containerId) || containerId.startsWith(cid))) {
      return true;
    }
    if (containerNetNames.has(net.name)) return true;
    return false;
  });
  return matched.length > 0 ? matched : networks;
}

function filterVolumesForContainer(
  volumes: DockerDetailResult["volumes"],
  container: NonNullable<DockerDetailResult["container"]>,
): DockerDetailResult["volumes"] {
  // Docker mount `source` của named volume thường là mountpoint path
  // (/var/lib/docker/volumes/<name>/_data) chứ KHÔNG phải tên volume.
  // Ưu tiên field `name` (BE mới capture); fallback parse path; cuối cùng
  // fallback so khớp trực tiếp source với volume name (data cũ).
  const PATH_RE = /\/volumes\/([^/]+)\/_data\/?$/;
  const names = new Set<string>();
  for (const m of container.mounts) {
    if ((m.type ?? "").toLowerCase() !== "volume") continue;
    if (m.name) { names.add(m.name); continue; }
    if (m.source) {
      const match = PATH_RE.exec(m.source);
      if (match) names.add(match[1]!);
      else names.add(m.source);  // fallback: data cũ có thể đã đặt source=name
    }
  }
  if (names.size === 0) return [];
  return volumes.filter((v) => names.has(v.name));
}

function fmtBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GiB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(2)} MiB`;
  if (n >= 1024) return `${(n / 1024).toFixed(2)} KiB`;
  return `${n} B`;
}
