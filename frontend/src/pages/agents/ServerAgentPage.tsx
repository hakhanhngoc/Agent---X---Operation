import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  History,
  Info,
  MemoryStick,
  Network,
  Play,
  RefreshCw,
  Search as SearchIcon,
  Server,
  Settings,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { ChatPanel } from "@/components/agents/ChatPanel";
import { HealthReportView } from "@/components/agents/HealthReportView";
import { useServerList } from "@/hooks/useServers";
import { serverApi } from "@/lib/api/inventory";
import {
  useDeleteHistoryItem,
  useServerAgentHealth,
  useServerAgentHistory,
} from "@/hooks/useServerAgent";
import type { ChatContext } from "@/lib/api/serverAgent";
import { serverAgentApi } from "@/lib/api/serverAgent";
import type { CiServer } from "@/types/inventory";
import type { ServerHealthReport } from "@/types/serverAgent";

const SEARCH_LIMIT = 10;
const STATUS_OPTIONS = ["ALL", "HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"] as const;
type StatusFilter = (typeof STATUS_OPTIONS)[number];

export function ServerAgentPage() {
  const { t } = useTranslation();
  // Search dropdown state
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Selection + active report. Lưu full object (không phải chỉ id) để
  // không phụ thuộc danh sách `servers` đang fetch — search clear sau khi pick
  // sẽ refetch top-50 và có thể không chứa server đang chọn.
  const [selectedServer, setSelectedServer] = useState<CiServer | null>(null);
  const [activeReport, setActiveReport] = useState<ServerHealthReport | null>(null);
  const [running, setRunning] = useState(false);

  // History filters
  const [historyFilter, setHistoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const toast = useToast();

  // CMDB list — fetch theo search; nếu search rỗng, vẫn fetch top 50 để lookup history
  const { data: serverPage, isLoading: serversLoading } = useServerList(
    { q: search || undefined },
    0,
    50,
    "name,asc"
  );
  const servers: CiServer[] = serverPage?.content ?? [];

  // List rút gọn cho dropdown (chỉ khi đang gõ)
  const dropdownItems = useMemo(
    () => (search.trim() ? servers.slice(0, SEARCH_LIMIT) : []),
    [servers, search]
  );

  const selected = selectedServer;

  const health = useServerAgentHealth();
  const history = useServerAgentHistory(50);
  const deleteHistoryMut = useDeleteHistoryItem();

  const serviceUp = health.data?.status === "ok";

  // Close dropdown khi click outside
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  const onPickServer = (s: CiServer) => {
    setSelectedServer(s);
    setSearch("");
    setDropdownOpen(false);
    setActiveReport(null);
  };

  const onRunCheck = async () => {
    if (selected == null) return;
    setRunning(true);
    try {
      const res = await serverApi.runHealthCheck(selected.id);
      setActiveReport(res.report);
      toast.success(
        t("agents.toast.completed"),
        `${res.report.overall_status} · score ${res.report.health_score}/100`
      );
      history.refetch();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(t("agents.toast.check_failed"), msg);
    } finally {
      setRunning(false);
    }
  };

  // Click 1 history item → load report + tự đổi selected server cho khớp IP (option b)
  const onSelectHistory = async (historyId: string, serverIp: string) => {
    try {
      const report = await serverAgentApi.getHistoryItem(historyId);
      setActiveReport(report);
      // Tìm server trong CMDB khớp IP. `servers` đang fetch top-50 hoặc theo search;
      // nếu không có trong list, giữ nguyên selection cũ (report vẫn hiện).
      const matched = servers.find(
        (s) => s.ipPrivate === serverIp || s.ipPublic === serverIp
      );
      if (matched) {
        setSelectedServer(matched);
      }
    } catch (err) {
      toast.error(t("agents.toast.history_load_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const onDeleteHistory = async (historyId: string) => {
    try {
      await deleteHistoryMut.mutateAsync(historyId);
    } catch (err) {
      toast.error(t("agents.toast.delete_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  // Filter history client-side
  const filteredHistory = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    return (history.data ?? []).filter((h) => {
      if (statusFilter !== "ALL" && h.overall_status !== statusFilter) return false;
      if (q) {
        const text = `${h.hostname ?? ""} ${h.server_ip}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [history.data, historyFilter, statusFilter]);

  // Build context để gửi kèm chat — server đang chọn + report tóm tắt + history gần
  const chatContext = useMemo<ChatContext>(() => {
    const ctx: ChatContext = {
      selected_server: selected
        ? {
            ip: selected.ipPrivate ?? selected.ipPublic ?? "",
            hostname: selected.hostname,
            name: selected.name,
            os: selected.osName,
          }
        : null,
      active_report_summary: activeReport
        ? {
            overall_status: activeReport.overall_status,
            health_score: activeReport.health_score,
            check_timestamp: activeReport.check_timestamp,
            issues_count: activeReport.issues.length,
            top_issues: activeReport.issues.slice(0, 5).map((i) => ({
              severity: i.severity,
              category: i.category,
              title: i.title,
            })),
          }
        : null,
      recent_history: (history.data ?? []).slice(0, 5).map((h) => ({
        server_ip: h.server_ip,
        hostname: h.hostname,
        overall_status: h.overall_status,
        health_score: h.health_score,
        checked_at: h.checked_at,
      })),
    };
    return ctx;
  }, [selected, activeReport, history.data]);

  const canRunCheck = Boolean(selected?.healthCheckConfigured && serviceUp && !running);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-full bg-cyan-50 flex items-center justify-center">
            <Server className="h-6 w-6 text-cyan-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Server Agent</h1>
            <p className="text-sm text-slate-500">
              Chọn server từ CMDB → Agent thu thập metrics → AI phân tích + đề xuất
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              serviceUp ? "bg-emerald-500" : "bg-red-500"
            }`}
          />
          <span className="text-slate-600">
            {serviceUp
              ? `Agent service OK (${health.data?.history_count} history)`
              : t("agents.server.offline_hint")}
          </span>
        </div>
      </div>

      {!serviceUp && !health.isLoading && (
        <Alert variant="warning">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="text-xs space-y-1">
              <div className="font-medium">Python agent service chưa chạy.</div>
              <div>
                Khởi động trong terminal:{" "}
                <code className="bg-amber-100 px-1 rounded">server-agent serve --port 8001</code>
              </div>
            </div>
          </div>
        </Alert>
      )}

      {/* ─── PHẦN 1: Search bar (full width) ─────────────────────────── */}
      <div ref={searchRef} className="relative">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setDropdownOpen(true);
          }}
          onFocus={() => setDropdownOpen(true)}
          placeholder={t("agents.server.search_placeholder")}
          className="pl-9 h-11"
        />

        {/* Dropdown autocomplete */}
        {dropdownOpen && search.trim() && (
          <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden">
            {serversLoading ? (
              <div className="p-3 text-xs text-slate-500">Đang tìm…</div>
            ) : dropdownItems.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">
                Không thấy server nào khớp. Thử từ khoá khác hoặc{" "}
                <Link to="/inventory/servers/new" className="underline">
                  tạo mới
                </Link>
                .
              </div>
            ) : (
              <ul className="max-h-[360px] overflow-y-auto">
                {dropdownItems.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => onPickServer(s)}
                      className="w-full text-left p-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-0 flex items-center gap-3"
                    >
                      <Server className="h-4 w-4 text-slate-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {s.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {s.hostname ?? "—"} · {s.ipPrivate ?? s.ipPublic ?? "—"} ·{" "}
                          {s.osName ?? "—"}
                        </div>
                      </div>
                      {s.healthCheckConfigured ? (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-500 shrink-0"
                          aria-label="SSH configured"
                        />
                      ) : (
                        <AlertCircle
                          className="h-4 w-4 text-amber-500 shrink-0"
                          aria-label="Not configured"
                        />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* ─── PHẦN 2: Dynamic — Metrics info HOẶC Server info + Report ─ */}
      {selected ? (
        <div className="space-y-4">
          {/* Selected server card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <Server className="h-4 w-4 text-cyan-600" />
                Server đã chọn — {selected.name}
              </CardTitle>
              <button
                onClick={() => {
                  setSelectedServer(null);
                  setActiveReport(null);
                }}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Đổi server
              </button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                <KV label="Code" value={<code className="text-[10px]">{selected.code}</code>} />
                <KV label="Hostname" value={selected.hostname ?? "—"} />
                <KV label="IP" value={selected.ipPrivate ?? selected.ipPublic ?? "—"} />
                <KV label="OS" value={selected.osName ?? "—"} />
                <KV label="Environment" value={selected.environment ?? "—"} />
                <KV label="Status" value={selected.status ?? "—"} />
                <KV
                  label="SSH"
                  value={
                    selected.healthCheckConfigured ? (
                      <span className="text-emerald-600">
                        ✅ {selected.sshAuthMethod}
                      </span>
                    ) : (
                      <span className="text-amber-600">⚠️ chưa cấu hình</span>
                    )
                  }
                />
                <KV
                  label="Link"
                  value={
                    <Link
                      to={`/inventory/servers/${selected.id}`}
                      className="text-slate-700 underline"
                    >
                      → CI detail
                    </Link>
                  }
                />
              </div>

              {selected.healthCheckConfigured ? (
                <Can permission="server.health_check.run">
                  <Button
                    onClick={onRunCheck}
                    disabled={running || !serviceUp}
                    className="w-full md:w-auto"
                  >
                    {running ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-1 animate-spin" />
                        Đang check (~30-60s)…
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 mr-1" />
                        Run health check
                      </>
                    )}
                  </Button>
                </Can>
              ) : (
                <Alert variant="warning">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <div className="text-xs">
                      <div className="font-medium">Server này chưa cấu hình SSH</div>
                      <div className="mt-1">
                        Cần nhập SSH user + key/password để Health Check Agent kết nối được.
                      </div>
                      <Can permission="ci.write">
                        <Link
                          to={`/inventory/servers/${selected.id}/edit`}
                          className="mt-2 inline-flex items-center gap-1 text-amber-900 underline"
                        >
                          <Settings className="h-3 w-3" />
                          Cấu hình ngay
                        </Link>
                      </Can>
                    </div>
                  </div>
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* Report (chỉ hiện khi có activeReport) */}
          {activeReport && <HealthReportView report={activeReport} />}
        </div>
      ) : (
        <MetricsInfoPanel />
      )}

      {/* ─── PHẦN 3: History full-width ───────────────────────────────── */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <History className="h-4 w-4" /> Lịch sử health check
          </CardTitle>
          <button
            onClick={() => history.refetch()}
            className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Filter row */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                placeholder={t("agents.server.history_filter_placeholder")}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === "ALL" ? t("agents.history.all_status") : s}
                </option>
              ))}
            </select>
          </div>

          {/* History list */}
          {history.isLoading ? (
            <div className="text-xs text-slate-500 p-4 text-center">Đang tải…</div>
          ) : filteredHistory.length === 0 ? (
            <div className="text-xs text-slate-500 p-4 text-center">
              {history.data && history.data.length > 0
                ? t("agents.history.empty_with_filter")
                : t("agents.history.empty")}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
              {filteredHistory.map((h) => (
                <li
                  key={h.id}
                  className="flex items-center gap-3 p-2.5 hover:bg-slate-50 cursor-pointer group"
                  onClick={() => onSelectHistory(h.id, h.server_ip)}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      h.overall_status === "HEALTHY"
                        ? "bg-emerald-500"
                        : h.overall_status === "WARNING"
                        ? "bg-amber-500"
                        : h.overall_status === "CRITICAL"
                        ? "bg-red-500"
                        : "bg-slate-400"
                    }`}
                  />
                  <div className="flex-1 min-w-0 grid grid-cols-12 gap-2 items-center text-xs">
                    <div className="col-span-4 min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {h.hostname ?? h.server_ip}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">{h.server_ip}</div>
                    </div>
                    <div className="col-span-2">
                      <StatusBadge status={h.overall_status} />
                    </div>
                    <div className="col-span-1 font-mono text-slate-700">
                      {h.health_score}
                    </div>
                    <div className="col-span-3 text-slate-500">
                      {new Date(h.checked_at).toLocaleString()}
                    </div>
                    <div className="col-span-2 text-slate-500">
                      {h.issue_count} issues · {h.duration_seconds.toFixed(1)}s
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteHistory(h.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 shrink-0"
                    title={t("common.delete")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="text-[10px] text-slate-500">
            Hiển thị {filteredHistory.length} / {history.data?.length ?? 0} bản ghi
          </div>
        </CardContent>
      </Card>

      {/* Chat panel — floating bottom-right */}
      <ChatPanel
        context={chatContext}
        onRunCheck={onRunCheck}
        canRunCheck={canRunCheck}
      />
    </div>
  );
}

// ─── Components con ─────────────────────────────────────────────────────

function KV({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-[10px] uppercase text-slate-500">{label}</dt>
      <dd className="text-slate-900 truncate">{value}</dd>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const palette: Record<string, string> = {
    HEALTHY: "bg-emerald-100 text-emerald-700",
    WARNING: "bg-amber-100 text-amber-700",
    CRITICAL: "bg-red-100 text-red-700",
    UNREACHABLE: "bg-slate-200 text-slate-700",
  };
  return (
    <span
      className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
        palette[status] ?? "bg-slate-100 text-slate-700"
      }`}
    >
      {status}
    </span>
  );
}

function MetricsInfoPanel() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Info className="h-4 w-4 text-blue-600" />
          Các metric Health Check sẽ thu thập
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <MetricGroup
            icon={Cpu}
            iconColor="text-cyan-600 bg-cyan-50"
            title="CPU"
            items={[
              "Usage %, Load avg 1/5/15m",
              "IO wait, Steal (VM), số cores",
              "Top 5 process tiêu CPU nhiều nhất",
            ]}
          />
          <MetricGroup
            icon={MemoryStick}
            iconColor="text-emerald-600 bg-emerald-50"
            title="RAM & Swap"
            items={[
              "Total / Used / Available MB, %",
              "Swap used %, OOM kill count",
              "Top 5 process ngốn RAM nhiều nhất",
            ]}
          />
          <MetricGroup
            icon={HardDrive}
            iconColor="text-amber-600 bg-amber-50"
            title="Disk"
            items={[
              "Partitions: filesystem, used %, inode %",
              "IO per device: IOPS, MB/s",
              "await (ms), util %",
            ]}
          />
          <MetricGroup
            icon={Network}
            iconColor="text-purple-600 bg-purple-50"
            title="Network"
            items={[
              "Interfaces: rx/tx MB/s",
              "Errors, drops per interface",
              "TCP: ESTABLISHED, TIME_WAIT, CLOSE_WAIT",
            ]}
          />
          <MetricGroup
            icon={Database}
            iconColor="text-slate-600 bg-slate-100"
            title="System"
            items={[
              "Uptime, last reboot, kernel, OS",
              "Zombie process, total processes",
              "Open FD / FD limit, clock offset",
              "Failed systemd services",
              "10 dòng error gần nhất từ syslog",
            ]}
          />
          <MetricGroup
            icon={Sparkles}
            iconColor="text-blue-600 bg-blue-50"
            title="AI Analysis (GPT-5.4-mini)"
            items={[
              "Phân tích root cause + correlation",
              "Đề xuất xử lý theo thứ tự ưu tiên",
              "Mỗi đề xuất kèm OS command",
              "Risk if done / not done + rollback plan",
              "Token usage + cost estimate",
            ]}
          />
        </div>

        <Alert variant="info" className="mt-4">
          <div className="flex items-start gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="text-xs">
              <div className="font-medium">
                Tìm 1 server ở thanh search phía trên để bắt đầu.
              </div>
              <div className="mt-1 text-slate-600">
                Agent chỉ chạy lệnh <em>read-only</em> qua SSH. Toàn bộ credential lấy
                từ CMDB, không cần nhập lại.
              </div>
            </div>
          </div>
        </Alert>
      </CardContent>
    </Card>
  );
}

function MetricGroup({
  icon: Icon,
  iconColor,
  title,
  items,
}: {
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  title: string;
  items: string[];
}) {
  return (
    <div className="border border-slate-200 rounded-md p-3 space-y-2">
      <div className="flex items-center gap-2">
        <div className={`h-7 w-7 rounded-md flex items-center justify-center ${iconColor}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="font-semibold text-slate-900">{title}</div>
      </div>
      <ul className="space-y-1 text-slate-600 ml-1">
        {items.map((it, idx) => (
          <li key={idx} className="flex gap-1.5">
            <span className="text-slate-400">•</span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
