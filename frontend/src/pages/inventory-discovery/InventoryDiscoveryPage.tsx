import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AxiosError } from "axios";
import {
  Database, Container, Activity, Wrench, Search, MessageSquare,
  Globe, GitBranch, Box, Loader2, Plus, Eye,
} from "lucide-react";
import { DockerDetailModal } from "@/components/applications/DockerDetailModal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { useServerList } from "@/hooks/useServers";
import { serverApi } from "@/lib/api/inventory";
import type { ApiError } from "@/lib/auth/types";
import type { DiscoveredApp } from "@/types/inventory";

// Icon + màu badge theo kind — đồng bộ với ApplicationFormPage để consistent UX.
const KIND_META: Record<string, { Icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  WEB:        { Icon: Globe,          cls: "bg-blue-100 text-blue-700" },
  DATABASE:   { Icon: Database,       cls: "bg-purple-100 text-purple-700" },
  CACHE:      { Icon: Box,            cls: "bg-amber-100 text-amber-700" },
  MESSAGING:  { Icon: MessageSquare,  cls: "bg-pink-100 text-pink-700" },
  SEARCH:     { Icon: Search,         cls: "bg-cyan-100 text-cyan-700" },
  MIDDLEWARE: { Icon: Wrench,         cls: "bg-slate-100 text-slate-700" },
  CONTAINER:  { Icon: Container,      cls: "bg-indigo-100 text-indigo-700" },
  MONITORING: { Icon: Activity,       cls: "bg-emerald-100 text-emerald-700" },
  DEVOPS:     { Icon: GitBranch,      cls: "bg-orange-100 text-orange-700" },
  OTHER:      { Icon: Box,            cls: "bg-slate-100 text-slate-700" },
};

/** Item nào liên quan Docker: service "Docker" (daemon) hoặc container "Container: xxx". */
function isDockerItem(app: DiscoveredApp): boolean {
  return app.name === "Docker"
    || app.service_name === "docker"
    || app.service_name.startsWith("docker:")
    || app.kind === "CONTAINER";
}

/** Trích tên container từ DiscoveredApp.service_name. "docker:my-app" → "my-app".
 *  Trả undefined nếu là Docker daemon (không có container cụ thể). */
function extractContainerName(app: DiscoveredApp): string | undefined {
  if (app.service_name.startsWith("docker:")) {
    return app.service_name.substring("docker:".length);
  }
  return undefined;
}

export function InventoryDiscoveryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();

  // Server picker — list 100 server đầu (đủ cho pilot).
  const { data: serverPage } = useServerList({}, 0, 100, "name,asc");

  const [selectedServerId, setSelectedServerId] = useState<string>("");
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<DiscoveredApp[] | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedServerLabel, setScannedServerLabel] = useState<string>("");
  // Modal "View detail" — chỉ open khi user click trên Docker app/container.
  const [detailApp, setDetailApp] = useState<DiscoveredApp | null>(null);

  async function handleScan() {
    setScanError(null);
    setScanResult(null);
    if (!selectedServerId) {
      toast.warning(t("applications.scan.scan_failed"), t("applications.scan.no_server_selected"));
      return;
    }
    const sid = Number(selectedServerId);
    const srv = serverPage?.content.find((s) => s.id === sid);
    setScannedServerLabel(srv ? `${srv.name} (${srv.hostname})` : `#${sid}`);
    setScanning(true);
    try {
      const result = await serverApi.scanApps(sid);
      setScanResult(result.apps);
      if (result.apps.length === 0) {
        toast.info(t("applications.scan.scan_success", { count: 0 }), t("applications.scan.scan_empty"));
      } else {
        toast.success(t("applications.scan.scan_success", { count: result.apps.length }));
      }
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      setScanError(msg);
      toast.error(t("applications.scan.scan_failed"), msg);
    } finally {
      setScanning(false);
    }
  }

  /** Click "Tạo mới" → navigate sang form Application với prefill payload qua location.state. */
  function handleCreate(app: DiscoveredApp) {
    navigate("/inventory/applications/new", {
      state: { prefillApp: app, prefillServerLabel: scannedServerLabel },
    });
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("inventory_discovery.title")}</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("applications.scan.section_title")}</CardTitle>
          <p className="text-xs text-slate-500 mt-1">{t("applications.scan.section_hint")}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="md:col-span-2 space-y-1">
              <Label>{t("applications.scan.server_label")}</Label>
              <select
                className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                value={selectedServerId}
                onChange={(e) => setSelectedServerId(e.target.value)}
              >
                <option value="">{t("applications.scan.server_placeholder")}</option>
                {serverPage?.content
                  .filter((s) => s.sshUsername)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.hostname} ({s.ipPrivate ?? s.ipPublic ?? "no-ip"})
                    </option>
                  ))}
              </select>
            </div>
            <Button
              type="button"
              onClick={handleScan}
              disabled={scanning || !selectedServerId}
              className="h-10"
            >
              {scanning ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t("applications.scan.scanning")}
                </>
              ) : (
                <>
                  <Search className="h-4 w-4 mr-2" />
                  {t("applications.scan.scan_button")}
                </>
              )}
            </Button>
          </div>

          {scanError && <Alert variant="destructive">{scanError}</Alert>}

          {scanResult !== null && scanResult.length === 0 && (
            <Alert variant="info">{t("applications.scan.scan_empty")}</Alert>
          )}

          {scanResult && scanResult.length > 0 && (
            <div>
              <div className="text-xs font-medium text-slate-600 mb-2">
                {t("applications.scan.result_title", { count: scanResult.length })}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {scanResult.map((app, i) => {
                  const meta = KIND_META[app.kind] ?? KIND_META.OTHER;
                  const Icon = meta.Icon;
                  return (
                    <div
                      key={`${app.service_name}-${i}`}
                      className="border border-slate-200 rounded-md p-3 bg-white hover:border-slate-400 transition-colors"
                    >
                      <div className="flex items-start gap-2">
                        <Icon className={`h-5 w-5 mt-0.5 ${meta.cls.replace("bg-", "text-").split(" ")[1]}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-slate-900">{app.name}</span>
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${meta.cls}`}>
                              {app.kind}
                            </span>
                            {app.version && (
                              <span className="text-[10px] font-mono text-slate-500">v{app.version}</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate" title={app.service_name}>
                            {t("applications.scan.service_label")}: <code>{app.service_name}</code>
                          </div>
                          {app.description && (
                            <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">{app.description}</div>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 flex justify-end gap-2">
                        {isDockerItem(app) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setDetailApp(app)}
                            title={t("applications.scan.detail_button")}
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            {t("applications.scan.detail_button")}
                          </Button>
                        )}
                        <Button type="button" size="sm" variant="outline" onClick={() => handleCreate(app)}>
                          <Plus className="h-3 w-3 mr-1" />
                          {t("applications.scan.fill_button")}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 mt-2">{t("applications.scan.fill_hint")}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal "View detail" cho Docker container */}
      {detailApp && selectedServerId && (
        <DockerDetailModal
          serverId={Number(selectedServerId)}
          serverLabel={scannedServerLabel || `Server #${selectedServerId}`}
          containerName={extractContainerName(detailApp)}
          onClose={() => setDetailApp(null)}
        />
      )}
    </div>
  );
}
