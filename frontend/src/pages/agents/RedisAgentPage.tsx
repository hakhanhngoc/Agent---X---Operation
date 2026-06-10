import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  History,
  Play,
  RefreshCw,
  Search as SearchIcon,
  Server,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { RedisHealthReportView } from "@/components/agents/RedisHealthReportView";
import { useApplicationList } from "@/hooks/useApplications";
import { redisAgentApi } from "@/lib/api/redisAgent";
import {
  useDeleteRedisHistoryItem,
  useRedisAgentHealth,
  useRedisAgentHistory,
} from "@/hooks/useRedisAgent";
import type { CiApplication } from "@/types/inventory";
import type { RedisHealthReport, RedisOverallStatus } from "@/types/redisAgent";

const SEARCH_LIMIT = 10;
const STATUS_OPTIONS = ["ALL", "HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"] as const;
type StatusFilter = (typeof STATUS_OPTIONS)[number];

/** Heuristic: app có vẻ là Redis instance. */
function looksLikeRedis(a: CiApplication): boolean {
  const hay = `${a.techStack ?? ""} ${a.name ?? ""} ${a.containerName ?? ""}`.toLowerCase();
  if (hay.includes("redis")) return true;
  if (a.port === 6379) return true;
  return false;
}

export function RedisAgentPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const [selected, setSelected] = useState<CiApplication | null>(null);
  const [activeReport, setActiveReport] = useState<RedisHealthReport | null>(null);
  const [running, setRunning] = useState(false);

  const [historyFilter, setHistoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  // Default search "redis" để dropdown ưu tiên Redis apps.
  const effectiveSearch = search.trim() || "redis";
  const { data: appPage, isLoading: appsLoading } = useApplicationList(
    { q: effectiveSearch },
    0,
    50,
    "name,asc",
  );
  const allApps: CiApplication[] = appPage?.content ?? [];

  // Filter ưu tiên app trông giống Redis. Nếu user gõ search tự do thì
  // hiển thị nguyên list (đỡ làm mất search behavior).
  const dropdownItems = useMemo(() => {
    const apps = search.trim() ? allApps : allApps.filter(looksLikeRedis);
    return apps.slice(0, SEARCH_LIMIT);
  }, [allApps, search]);

  const health = useRedisAgentHealth();
  const history = useRedisAgentHistory(50);
  const deleteHistoryMut = useDeleteRedisHistoryItem();
  const serviceUp = health.data?.status === "ok";

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  const onPick = (a: CiApplication) => {
    setSelected(a);
    setSearch("");
    setDropdownOpen(false);
    setActiveReport(null);
  };

  const canProbe = !!selected && !!selected.host && !!selected.port;

  const onRunCheck = async () => {
    if (!selected) return;
    setRunning(true);
    try {
      const res = await redisAgentApi.runCheck(selected.id);
      setActiveReport(res.report);
      toast.success(
        t("agents.toast.completed"),
        `${res.report.overall_status} · ${res.report.deployment} · score ${res.report.health_score}/100`,
      );
      history.refetch();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(t("agents.toast.check_failed"), msg);
    } finally {
      setRunning(false);
    }
  };

  const onSelectHistory = async (id: string, ciId: number) => {
    try {
      const report = await redisAgentApi.getHistoryItem(id);
      setActiveReport(report);
      const matched = allApps.find((a) => a.id === ciId);
      if (matched) setSelected(matched);
    } catch (err) {
      toast.error(
        t("agents.toast.history_load_failed"),
        err instanceof Error ? err.message : String(err),
      );
    }
  };

  const onDeleteHistory = async (id: string) => {
    try {
      await deleteHistoryMut.mutateAsync(id);
    } catch (err) {
      toast.error(
        t("agents.toast.delete_failed"),
        err instanceof Error ? err.message : String(err),
      );
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    return (history.data ?? []).filter((h) => {
      if (statusFilter !== "ALL" && h.overall_status !== statusFilter) return false;
      if (q) {
        const text = `${h.ci_code} ${h.ci_name}`.toLowerCase();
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
          <div className="h-12 w-12 rounded-full bg-red-50 flex items-center justify-center">
            <Database className="h-6 w-6 text-red-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {t("agents.redis.title")}
            </h1>
            <p className="text-sm text-slate-500">{t("agents.redis.subtitle")}</p>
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
              ? `Redis Agent OK (${health.data?.history_count} history)`
              : t("agents.redis.offline_hint")}
          </span>
        </div>
      </div>

      {!serviceUp && !health.isLoading && (
        <Alert variant="warning">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="text-xs space-y-1">
              <div className="font-medium">{t("agents.redis.agent_not_running")}</div>
              <div>
                <code className="bg-amber-100 px-1 rounded">
                  cd redis-health-agent &amp;&amp; redis-agent serve
                </code>{" "}
                (port 8005)
              </div>
            </div>
          </div>
        </Alert>
      )}

      {/* Search bar */}
      <div ref={searchRef} className="relative">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setDropdownOpen(true);
          }}
          onFocus={() => setDropdownOpen(true)}
          placeholder={t("agents.redis.search_placeholder")}
          className="pl-9 h-11"
        />

        {dropdownOpen && (
          <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden">
            {appsLoading ? (
              <div className="p-3 text-xs text-slate-500">{t("common.loading")}</div>
            ) : dropdownItems.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">
                {t("agents.redis.empty_hint")}{" "}
                <Link to="/inventory/applications/new" className="underline">
                  {t("common.create")}
                </Link>
                .
              </div>
            ) : (
              <ul className="max-h-[360px] overflow-y-auto">
                {dropdownItems.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => onPick(a)}
                      className="w-full text-left p-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-0 flex items-center gap-3"
                    >
                      <Database className="h-4 w-4 text-red-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {a.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {a.code}
                          {a.host && ` · ${a.host}${a.port ? `:${a.port}` : ""}`}
                          {a.techStack && ` · ${a.techStack}`}
                        </div>
                      </div>
                      {a.host && a.port ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Selected app */}
      {selected ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <Database className="h-4 w-4 text-red-600" />
                {t("agents.redis.selected")} — {selected.name}
              </CardTitle>
              <button
                onClick={() => {
                  setSelected(null);
                  setActiveReport(null);
                }}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                {t("agents.redis.change")}
              </button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                <KV label="Code" value={<code className="text-[10px]">{selected.code}</code>} />
                <KV label={t("applications.app_name")} value={selected.appName} />
                <KV label={t("applications.deployment.host_label")} value={selected.host ?? "—"} />
                <KV label={t("applications.deployment.port_label")} value={selected.port ?? 6379} />
                <KV
                  label={t("applications.deployment.container_name_label")}
                  value={selected.containerName ?? "—"}
                />
                <KV label="Tech stack" value={selected.techStack ?? "—"} />
              </div>

              {canProbe ? (
                <Can permission="ci.read">
                  <Button
                    onClick={onRunCheck}
                    disabled={running || !serviceUp}
                    className="w-full md:w-auto"
                  >
                    {running ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-1 animate-spin" />
                        {t("agents.redis.checking")}
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 mr-1" />
                        {t("agents.redis.run_check")}
                      </>
                    )}
                  </Button>
                </Can>
              ) : (
                <Alert variant="warning">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <div className="text-xs">
                      <div className="font-medium">{t("agents.redis.no_host_title")}</div>
                      <div className="mt-1">{t("agents.redis.no_host_hint")}</div>
                      <Can permission="ci.write">
                        <Link
                          to={`/inventory/applications/${selected.id}/edit`}
                          className="mt-2 inline-flex items-center gap-1 text-amber-900 underline"
                        >
                          {t("common.edit")}
                        </Link>
                      </Can>
                    </div>
                  </div>
                </Alert>
              )}

              <Link
                to={`/inventory/applications/${selected.id}`}
                className="text-xs text-slate-500 hover:text-slate-900 inline-block"
              >
                → {t("agents.redis.view_ci")}
              </Link>
            </CardContent>
          </Card>

          {activeReport && <RedisHealthReportView report={activeReport} />}
        </div>
      ) : (
        <RedisInfoPanel />
      )}

      {/* History */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <History className="h-4 w-4" /> {t("agents.redis.history_title")}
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
                placeholder={t("agents.redis.history_filter_placeholder")}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs"
              aria-label={t("agents.history.all_status")}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === "ALL" ? t("agents.history.all_status") : s}
                </option>
              ))}
            </select>
          </div>

          {history.isLoading ? (
            <div className="text-xs text-slate-500 p-4 text-center">{t("common.loading")}</div>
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
                  onClick={() => onSelectHistory(h.id, h.ci_id)}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${statusDot(h.overall_status)}`}
                  />
                  <div className="flex-1 min-w-0 grid grid-cols-12 gap-2 items-center text-xs">
                    <div className="col-span-4 min-w-0">
                      <div className="font-medium text-slate-900 truncate">{h.ci_name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{h.ci_code}</div>
                    </div>
                    <div className="col-span-2">
                      <StatusBadge status={h.overall_status} />
                    </div>
                    <div className="col-span-1 font-mono text-slate-700">{h.health_score}</div>
                    <div className="col-span-3 text-slate-500">
                      {new Date(h.checked_at).toLocaleString()}
                    </div>
                    <div className="col-span-2 text-slate-500">
                      {h.node_count}n · {h.deployment}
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
            {filteredHistory.length} / {history.data?.length ?? 0}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function statusDot(s: RedisOverallStatus): string {
  return s === "HEALTHY"
    ? "bg-emerald-500"
    : s === "WARNING"
      ? "bg-amber-500"
      : s === "CRITICAL"
        ? "bg-red-500"
        : "bg-slate-400";
}

function KV({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-[10px] uppercase text-slate-500">{label}</dt>
      <dd className="text-slate-900 truncate">{value}</dd>
    </div>
  );
}

function StatusBadge({ status }: { status: RedisOverallStatus }) {
  const palette: Record<RedisOverallStatus, string> = {
    HEALTHY: "bg-emerald-100 text-emerald-700",
    WARNING: "bg-amber-100 text-amber-700",
    CRITICAL: "bg-red-100 text-red-700",
    UNREACHABLE: "bg-slate-200 text-slate-700",
  };
  return (
    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${palette[status]}`}>
      {status}
    </span>
  );
}

function RedisInfoPanel() {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Server className="h-4 w-4 text-red-600" />
          {t("agents.redis.what_will_be_checked")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600">
          <InfoBox
            title={t("agents.redis.info_runtime")}
            items={[
              "PING / PONG",
              "INFO server/clients/stats/memory/persistence",
              "redis_version, uptime, role, ops/s",
            ]}
          />
          <InfoBox
            title={t("agents.redis.info_topology")}
            items={[
              "Replication: role + master_link_status + lag",
              "Cluster: nodes discovery (CLUSTER NODES)",
              "Probe peer node song song",
            ]}
          />
          <InfoBox
            title={t("agents.redis.info_diag")}
            items={[
              "SLOWLOG GET (top 10)",
              "CLIENT LIST (top 10 by age)",
              "Eviction / rejected_connections / hit ratio",
              "RDB / AOF status",
            ]}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function InfoBox({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="border border-slate-200 rounded-md p-3 space-y-1.5">
      <div className="font-semibold text-slate-900">{title}</div>
      <ul className="space-y-1 ml-1">
        {items.map((it, i) => (
          <li key={i} className="flex gap-1.5">
            <span className="text-slate-400">•</span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
