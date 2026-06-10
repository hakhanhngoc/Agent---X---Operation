import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AxiosError } from "axios";
import { encodePrefill } from "@/lib/prefillPayload";
import {
  Database, Container, Activity, Wrench, Search, MessageSquare,
  Globe, GitBranch, Box, Loader2, Plus, Eye, CheckCircle2, ExternalLink,
} from "lucide-react";
import { DockerDetailModal } from "@/components/applications/DockerDetailModal";
import { CmdbCiPreviewModal } from "@/components/inventory/CmdbCiPreviewModal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { useServerList } from "@/hooks/useServers";
import { serverApi } from "@/lib/api/inventory";
import type { ApiError } from "@/lib/auth/types";
import type { DiscoveredApp, DiscoveryMatch } from "@/types/inventory";

// Icon + màu badge theo kind — đồng bộ với ApplicationFormPage để consistent UX.
type KindMeta = { Icon: React.ComponentType<{ className?: string }>; cls: string };

const FALLBACK_KIND_META: KindMeta = { Icon: Box, cls: "bg-slate-100 text-slate-700" };

const KIND_META: Record<string, KindMeta> = {
  WEB:        { Icon: Globe,          cls: "bg-blue-100 text-blue-700" },
  DATABASE:   { Icon: Database,       cls: "bg-purple-100 text-purple-700" },
  CACHE:      { Icon: Box,            cls: "bg-amber-100 text-amber-700" },
  MESSAGING:  { Icon: MessageSquare,  cls: "bg-pink-100 text-pink-700" },
  SEARCH:     { Icon: Search,         cls: "bg-cyan-100 text-cyan-700" },
  MIDDLEWARE: { Icon: Wrench,         cls: "bg-slate-100 text-slate-700" },
  CONTAINER:  { Icon: Container,      cls: "bg-indigo-100 text-indigo-700" },
  MONITORING: { Icon: Activity,       cls: "bg-emerald-100 text-emerald-700" },
  DEVOPS:     { Icon: GitBranch,      cls: "bg-orange-100 text-orange-700" },
  OTHER:      FALLBACK_KIND_META,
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
  const toast = useToast();

  // Server picker — list 100 server đầu (đủ cho pilot).
  const { data: serverPage } = useServerList({}, 0, 100, "name,asc");

  const [selectedServerId, setSelectedServerId] = useState<string>("");
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<DiscoveredApp[] | null>(null);
  // `matches` align theo index với `scanResult`. matches[i].ciId != null nghĩa
  // là app[i] đã có CI trong CMDB → render "Xem chi tiết" thay vì "Tạo mới".
  const [matches, setMatches] = useState<DiscoveryMatch[]>([]);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedServerLabel, setScannedServerLabel] = useState<string>("");
  // Modal "View detail" — chỉ open khi user click trên Docker app/container.
  const [detailApp, setDetailApp] = useState<DiscoveredApp | null>(null);
  // Modal "View in CMDB" — preview CI đã match thay vì nav sang tab mới.
  const [previewMatch, setPreviewMatch] = useState<DiscoveryMatch | null>(null);
  // Filter: chỉ hiển thị app chưa có trong CMDB (mặc định off = show all).
  const [hideMatched, setHideMatched] = useState(false);

  async function handleScan() {
    setScanError(null);
    setScanResult(null);
    setMatches([]);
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
        // Match với CMDB — không block UI nếu fail, chỉ log + báo toast info.
        // Khi fail, matches để rỗng → tất cả app render với button "Tạo mới" như cũ.
        try {
          const matchRes = await serverApi.matchDiscovered(sid, result.apps);
          setMatches(matchRes.matches);
        } catch (matchErr) {
          const ax = matchErr as AxiosError<ApiError>;
          // eslint-disable-next-line no-console
          console.warn("matchDiscovered failed:", ax.response?.data?.message ?? ax.message);
        }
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

  /** Click "Tạo mới":
   *  - kind = DATABASE → form Database (vào danh mục Database)
   *  - kind khác → form Application
   *
   *  Luôn mở tab mới để tab /inventory/discovery giữ nguyên state scan,
   *  user có thể tạo nhiều CI liên tiếp cho cùng 1 lần scan. Prefill payload
   *  truyền qua `?prefill=<base64-json>` (location.state không xuyên được sang
   *  tab mới). Không fallback navigate cùng tab — `window.open` với noopener
   *  luôn trả null theo spec, nên không detect được popup blocked. Nếu browser
   *  chặn popup, user thấy icon ở address bar và quyết định bật.
   */
  function handleCreate(app: DiscoveredApp) {
    const sid = Number(selectedServerId);
    const srv = serverPage?.content.find((s) => s.id === sid);
    const isDb = app.kind === "DATABASE";
    const basePath = isDb ? "/inventory/databases/new" : "/inventory/applications/new";
    // Server host hint dùng chung cho cả 2 nhánh — DB cần để fill host CI database;
    // Application (Sprint B) cần để fill 3-key deployment identity.
    const hostHint = srv?.ipPrivate ?? srv?.ipPublic ?? srv?.hostname ?? undefined;

    const payload = {
      prefillApp: app,
      prefillServerLabel: scannedServerLabel,
      prefillHost: hostHint,
    };

    const url = `${basePath}?prefill=${encodePrefill(payload)}`;
    window.open(url, "_blank", "noopener,noreferrer");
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
              <Label htmlFor="discovery-server-picker">{t("applications.scan.server_label")}</Label>
              <select
                id="discovery-server-picker"
                aria-label={t("applications.scan.server_label")}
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
              <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                <div className="text-xs font-medium text-slate-600">
                  {t("applications.scan.result_title", { count: scanResult.length })}
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-slate-300"
                    checked={hideMatched}
                    onChange={(e) => setHideMatched(e.target.checked)}
                  />
                  {t("applications.scan.hide_matched_label")}
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {scanResult.map((app, i) => {
                  const meta: KindMeta = KIND_META[app.kind] ?? FALLBACK_KIND_META;
                  const Icon = meta.Icon;
                  const match = matches[i];
                  const matched = !!(match && match.ciId);
                  if (hideMatched && matched) return null;
                  return (
                    <div
                      key={`${app.service_name}-${i}`}
                      className={
                        "border rounded-md p-3 transition-colors " +
                        (matched
                          ? "border-emerald-300 bg-emerald-50/40 hover:border-emerald-400"
                          : "border-slate-200 bg-white hover:border-slate-400")
                      }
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
                            {app.port != null && (
                              <span className="text-[10px] font-mono text-slate-500">:{app.port}</span>
                            )}
                            {matched && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                {t("inventory_discovery.in_cmdb_badge")}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate" title={app.service_name}>
                            {t("applications.scan.service_label")}: <code>{app.service_name}</code>
                          </div>
                          {matched && match && (
                            <div className="text-[11px] text-emerald-700 mt-1 truncate">
                              → <code className="font-mono">{match.code}</code> · {match.name}
                            </div>
                          )}
                          {app.description && !matched && (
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
                        {matched && match?.viewUrl ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setPreviewMatch(match)}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            {t("inventory_discovery.view_detail")}
                          </Button>
                        ) : (
                          <Button type="button" size="sm" variant="outline" onClick={() => handleCreate(app)}>
                            <Plus className="h-3 w-3 mr-1" />
                            {t("applications.scan.fill_button")}
                          </Button>
                        )}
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

      {/* Modal "View in CMDB" — preview CI đã match */}
      {previewMatch && (
        <CmdbCiPreviewModal match={previewMatch} onClose={() => setPreviewMatch(null)} />
      )}
    </div>
  );
}
