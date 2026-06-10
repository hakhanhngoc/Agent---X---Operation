import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Database,
  GitBranch,
  HardDrive,
  History,
  Info,
  Layers,
  Link2,
  Lock,
  Play,
  RefreshCw,
  Search as SearchIcon,
  Settings,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { DbClusterReportView } from "@/components/agents/DbClusterReportView";
import { useDatabaseList } from "@/hooks/useDatabases";
import { databaseApi } from "@/lib/api/databases";
import {
  useDbAgentHealth,
  useDbAgentHistory,
  useDeleteDbHistoryItem,
} from "@/hooks/useDbAgent";
import { dbAgentApi } from "@/lib/api/dbAgent";
import type { CiDatabase } from "@/types/inventory";
import type { DatabaseClusterHealthReport, DbClusterStatus } from "@/types/dbAgent";

const SEARCH_LIMIT = 10;
const STATUS_OPTIONS = [
  "ALL",
  "HEALTHY",
  "DEGRADED",
  "CRITICAL",
  "SPLIT_BRAIN",
  "PARTIAL_DOWN",
  "DOWN",
] as const;
type StatusFilter = (typeof STATUS_OPTIONS)[number];

export function DatabaseAgentPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeReport, setActiveReport] = useState<DatabaseClusterHealthReport | null>(null);
  const [running, setRunning] = useState(false);

  const [historyFilter, setHistoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const toast = useToast();

  const { data: dbPage, isLoading: dbsLoading } = useDatabaseList(
    { q: search || undefined },
    0,
    50,
    "name,asc"
  );
  const dbs: CiDatabase[] = dbPage?.content ?? [];

  const dropdownItems = useMemo(
    () => (search.trim() ? dbs.slice(0, SEARCH_LIMIT) : []),
    [dbs, search]
  );

  const selected = useMemo(
    () => dbs.find((d) => d.id === selectedId) ?? null,
    [dbs, selectedId]
  );

  // Peers — các CI khác cùng cluster_name + engine (cluster sẽ check song song)
  const clusterPeers = useMemo(() => {
    if (!selected?.dbClusterName) return [];
    return dbs.filter(
      (d) =>
        d.dbClusterName === selected.dbClusterName &&
        d.engine === selected.engine &&
        d.id !== selected.id
    );
  }, [selected, dbs]);

  const health = useDbAgentHealth();
  const history = useDbAgentHistory(50);
  const deleteHistoryMut = useDeleteDbHistoryItem();
  const serviceUp = health.data?.status === "ok";

  // Close dropdown when click outside
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  const onPick = (d: CiDatabase) => {
    setSelectedId(d.id);
    setSearch("");
    setDropdownOpen(false);
    setActiveReport(null);
  };

  const onRunCheck = async () => {
    if (selected == null) return;
    setRunning(true);
    try {
      const res = await databaseApi.runHealthCheck(selected.id);
      setActiveReport(res.report);
      toast.success(
        t("agents.toast.completed"),
        `${res.report.cluster_status.status} · score ${res.report.cluster_health_score}/100`
      );
      history.refetch();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(t("agents.toast.check_failed"), msg);
    } finally {
      setRunning(false);
    }
  };

  // Click history → load report + tự đổi selected sang DB khớp cluster_name (option b)
  const onSelectHistory = async (historyId: string, clusterName: string) => {
    try {
      const report = await dbAgentApi.getHistoryItem(historyId);
      setActiveReport(report);
      // Tìm CI đầu tiên cùng cluster_name
      const matched = dbs.find((d) => d.dbClusterName === clusterName || d.code === clusterName);
      if (matched) {
        setSelectedId(matched.id);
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

  const filteredHistory = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    return (history.data ?? []).filter((h) => {
      if (statusFilter !== "ALL" && h.cluster_status !== statusFilter) return false;
      if (q) {
        const text = `${h.cluster_name} ${h.db_type} ${h.topology}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [history.data, historyFilter, statusFilter]);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-full bg-blue-50 flex items-center justify-center">
            <Database className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Database Agent</h1>
            <p className="text-sm text-slate-500">
              Chọn DB từ CMDB → Agent thu thập metrics cluster-wide → AI phân tích + đề xuất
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
              ? `DB Agent service OK (${health.data?.history_count} history)`
              : t("agents.database.offline_hint")}
          </span>
        </div>
      </div>

      {!serviceUp && !health.isLoading && (
        <Alert variant="warning">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="text-xs space-y-1">
              <div className="font-medium">Python DB-Agent service chưa chạy.</div>
              <div>
                Khởi động:{" "}
                <code className="bg-amber-100 px-1 rounded">
                  cd database-health-agent && db-agent serve
                </code>{" "}
                (port 8002)
              </div>
            </div>
          </div>
        </Alert>
      )}

      {/* ─── PHẦN 1: Search bar ─────────────────────────────────────── */}
      <div ref={searchRef} className="relative">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setDropdownOpen(true);
          }}
          onFocus={() => setDropdownOpen(true)}
          placeholder={t("agents.database.search_placeholder")}
          className="pl-9 h-11"
        />

        {dropdownOpen && search.trim() && (
          <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden">
            {dbsLoading ? (
              <div className="p-3 text-xs text-slate-500">Đang tìm…</div>
            ) : dropdownItems.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">
                Không thấy DB nào khớp. Thử từ khoá khác hoặc{" "}
                <Link to="/inventory/databases/new" className="underline">
                  tạo mới
                </Link>
                .
              </div>
            ) : (
              <ul className="max-h-[360px] overflow-y-auto">
                {dropdownItems.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => onPick(d)}
                      className="w-full text-left p-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-0 flex items-center gap-3"
                    >
                      <Database className="h-4 w-4 text-slate-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {d.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {d.engine} · {d.host ?? "?"}:{d.port ?? "?"}
                          {d.dbClusterName && (
                            <span className="text-blue-600"> · cluster: {d.dbClusterName}</span>
                          )}
                        </div>
                      </div>
                      {d.healthCheckConfigured ? (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-500 shrink-0"
                          aria-label="Configured"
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

      {/* ─── PHẦN 2: Dynamic ────────────────────────────────────────── */}
      {selected ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <Database className="h-4 w-4 text-blue-600" />
                Database đã chọn — {selected.name}
              </CardTitle>
              <button
                onClick={() => {
                  setSelectedId(null);
                  setActiveReport(null);
                }}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Đổi DB
              </button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                <KV label="Code" value={<code className="text-[10px]">{selected.code}</code>} />
                <KV label="Engine" value={selected.engine} />
                <KV label="DB name" value={selected.dbName} />
                <KV label="Host:Port" value={`${selected.host ?? "?"}:${selected.port ?? "?"}`} />
                <KV label="Topology" value={selected.dbTopology ?? "—"} />
                <KV label="Cluster" value={selected.dbClusterName ?? "(standalone)"} />
                <KV label="Role" value={selected.dbRoleInCluster ?? "—"} />
                <KV label="Expected nodes" value={selected.dbExpectedClusterSize?.toString() ?? "—"} />
              </div>

              {clusterPeers.length > 0 && (
                <div className="text-[11px] text-blue-700 bg-blue-50 p-2 rounded space-y-1">
                  <div className="font-medium">
                    Cluster <strong>{selected.dbClusterName}</strong> có {clusterPeers.length + 1} CI.
                    Health check sẽ chạy song song trên tất cả nodes.
                  </div>
                  <div className="text-blue-600 truncate">
                    Peers: {clusterPeers.map((p) => p.name).join(" · ")}
                  </div>
                </div>
              )}

              {selected.healthCheckConfigured ? (
                <Can permission="db.health_check.run">
                  <Button
                    onClick={onRunCheck}
                    disabled={running || !serviceUp}
                    className="w-full md:w-auto"
                  >
                    {running ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-1 animate-spin" />
                        Đang check (~30-120s)…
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
                      <div className="font-medium">
                        CI chưa cấu hình monitoring credential
                      </div>
                      <div className="mt-1">
                        Cần nhập DB user read-only + password để DB Agent kết nối.
                      </div>
                      <Can permission="ci.write">
                        <Link
                          to={`/inventory/databases/${selected.id}/edit`}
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

              <Link
                to={`/inventory/databases/${selected.id}`}
                className="text-xs text-slate-500 hover:text-slate-900 inline-block"
              >
                → Xem chi tiết CI
              </Link>
            </CardContent>
          </Card>

          {activeReport && <DbClusterReportView report={activeReport} />}
        </div>
      ) : (
        <DbMetricsInfoPanel />
      )}

      {/* ─── PHẦN 3: History ─────────────────────────────────────────── */}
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
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                placeholder={t("agents.database.history_filter_placeholder")}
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
                  onClick={() => onSelectHistory(h.id, h.cluster_name)}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      h.cluster_status === "HEALTHY"
                        ? "bg-emerald-500"
                        : h.cluster_status === "DEGRADED"
                        ? "bg-amber-500"
                        : h.cluster_status === "SPLIT_BRAIN"
                        ? "bg-red-700"
                        : h.cluster_status === "DOWN"
                        ? "bg-slate-700"
                        : "bg-red-500"
                    }`}
                  />
                  <div className="flex-1 min-w-0 grid grid-cols-12 gap-2 items-center text-xs">
                    <div className="col-span-4 min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {h.cluster_name}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {h.db_type} · {h.topology}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <ClusterStatusBadge status={h.cluster_status} />
                    </div>
                    <div className="col-span-1 font-mono text-slate-700">
                      {h.cluster_health_score}
                    </div>
                    <div className="col-span-3 text-slate-500">
                      {new Date(h.checked_at).toLocaleString()}
                    </div>
                    <div className="col-span-2 text-slate-500">
                      {h.node_count} nodes · {h.issue_count} issues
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
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────

function KV({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-[10px] uppercase text-slate-500">{label}</dt>
      <dd className="text-slate-900 truncate">{value}</dd>
    </div>
  );
}

function ClusterStatusBadge({ status }: { status: DbClusterStatus }) {
  const palette: Record<DbClusterStatus, string> = {
    HEALTHY: "bg-emerald-100 text-emerald-700",
    DEGRADED: "bg-amber-100 text-amber-700",
    CRITICAL: "bg-red-100 text-red-700",
    SPLIT_BRAIN: "bg-red-200 text-red-800",
    PARTIAL_DOWN: "bg-orange-100 text-orange-700",
    DOWN: "bg-slate-200 text-slate-700",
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

function DbMetricsInfoPanel() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Info className="h-4 w-4 text-blue-600" />
          Các metric Database Health Check sẽ thu thập
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <MetricGroup
            icon={Link2}
            iconColor="text-cyan-600 bg-cyan-50"
            title="Connections"
            items={[
              "Total / Active / Idle sessions",
              "Idle in transaction (PG)",
              "Blocked sessions, max_connections",
              "Connections used %",
            ]}
          />
          <MetricGroup
            icon={Zap}
            iconColor="text-emerald-600 bg-emerald-50"
            title="Cache"
            items={[
              "Buffer pool hit ratio %",
              "Pool size (shared_buffers / innodb_buffer_pool)",
              "Used vs Total memory cho cache",
            ]}
          />
          <MetricGroup
            icon={Lock}
            iconColor="text-amber-600 bg-amber-50"
            title="Locks"
            items={[
              "Total locks, waiting locks",
              "Longest wait time (seconds)",
              "Blocking chain detection",
            ]}
          />
          <MetricGroup
            icon={HardDrive}
            iconColor="text-purple-600 bg-purple-50"
            title="Storage"
            items={[
              "Database size, largest table",
              "WAL (PG) / binlog (MySQL) size",
              "Tablespace used % (Oracle/PG)",
            ]}
          />
          <MetricGroup
            icon={GitBranch}
            iconColor="text-blue-600 bg-blue-50"
            title="Replication"
            items={[
              "Lag (seconds, bytes)",
              "IO/SQL thread status (MySQL)",
              "WAL sender count, inactive slots (PG)",
              "GTID consistency, semisync status",
            ]}
          />
          <MetricGroup
            icon={Layers}
            iconColor="text-indigo-600 bg-indigo-50"
            title="Topology-specific"
            items={[
              "Galera: flow control, queue, split-brain",
              "Oracle RAC: gc waits, voting disk, OCR",
              "Data Guard: apply lag, transport, protection mode",
              "Group Replication: member states, primary",
            ]}
          />
          <MetricGroup
            icon={Banknote}
            iconColor="text-slate-600 bg-slate-100"
            title="Top queries"
            items={[
              "Top 5 query theo total time / calls",
              "Mean execution time, rows examined",
              "Query digest snippet",
            ]}
          />
          <MetricGroup
            icon={Database}
            iconColor="text-rose-600 bg-rose-50"
            title="OS metrics (qua Server Agent)"
            items={[
              "CPU / RAM / Disk / Network per node",
              "OS↔DB correlation: I/O wait → repl lag",
              "Cross-node patterns: all-nodes spike",
            ]}
          />
          <MetricGroup
            icon={Sparkles}
            iconColor="text-blue-600 bg-blue-50"
            title="AI Analysis (GPT-5.4-mini)"
            items={[
              "Topology-aware reasoning",
              "Cluster-level root cause + impact",
              "Recommendations theo scope (CLUSTER/NODE/OS)",
              "Token usage + cost estimate",
            ]}
          />
        </div>

        <Alert variant="info" className="mt-4">
          <div className="flex items-start gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="text-xs">
              <div className="font-medium">
                Tìm 1 database ở thanh search phía trên để bắt đầu.
              </div>
              <div className="mt-1 text-slate-600">
                Nếu DB có <code>cluster_name</code>, agent sẽ tự gom các CI cùng cluster
                lại và check song song. Toàn bộ query đều <em>read-only</em>, không tạo
                lock và không sửa data.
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
