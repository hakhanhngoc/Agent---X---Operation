import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  CheckCircle2,
  History,
  Layers,
  Play,
  RefreshCw,
  Search as SearchIcon,
  Trash2,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { KafkaHealthReportView } from "@/components/agents/KafkaHealthReportView";
import { useApplicationList } from "@/hooks/useApplications";
import { kafkaAgentApi } from "@/lib/api/kafkaAgent";
import {
  useDeleteKafkaHistoryItem,
  useKafkaAgentHealth,
  useKafkaAgentHistory,
} from "@/hooks/useKafkaAgent";
import type { CiApplication } from "@/types/inventory";
import type { KafkaHealthReport, KafkaOverallStatus } from "@/types/kafkaAgent";

const SEARCH_LIMIT = 10;
const STATUS_OPTIONS = ["ALL", "HEALTHY", "WARNING", "CRITICAL", "UNREACHABLE"] as const;
type StatusFilter = (typeof STATUS_OPTIONS)[number];

function looksLikeKafka(a: CiApplication): boolean {
  const hay = `${a.techStack ?? ""} ${a.name ?? ""} ${a.containerName ?? ""}`.toLowerCase();
  if (hay.includes("kafka")) return true;
  if (a.port === 9092 || a.port === 9093 || a.port === 9094) return true;
  return false;
}

export function KafkaAgentPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const [selected, setSelected] = useState<CiApplication | null>(null);
  const [activeReport, setActiveReport] = useState<KafkaHealthReport | null>(null);
  const [running, setRunning] = useState(false);

  const [historyFilter, setHistoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const effectiveSearch = search.trim() || "kafka";
  const { data: appPage, isLoading: appsLoading } = useApplicationList(
    { q: effectiveSearch },
    0,
    50,
    "name,asc",
  );
  const allApps: CiApplication[] = appPage?.content ?? [];
  const dropdownItems = useMemo(() => {
    const apps = search.trim() ? allApps : allApps.filter(looksLikeKafka);
    return apps.slice(0, SEARCH_LIMIT);
  }, [allApps, search]);

  const health = useKafkaAgentHealth();
  const history = useKafkaAgentHistory(50);
  const deleteHistoryMut = useDeleteKafkaHistoryItem();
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

  const canProbe = !!selected && !!selected.host;

  const onRunCheck = async () => {
    if (!selected) return;
    setRunning(true);
    try {
      const res = await kafkaAgentApi.runCheck(selected.id);
      setActiveReport(res.report);
      toast.success(
        t("agents.toast.completed"),
        `${res.report.overall_status} · ${res.report.brokers.length} brokers · ${res.report.consumer_groups.length} groups · score ${res.report.health_score}/100`,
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
      const report = await kafkaAgentApi.getHistoryItem(id);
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
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-full bg-orange-50 flex items-center justify-center">
            <Workflow className="h-6 w-6 text-orange-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t("agents.kafka.title")}</h1>
            <p className="text-sm text-slate-500">{t("agents.kafka.subtitle")}</p>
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
              ? `Kafka Agent OK (${health.data?.history_count} history)`
              : t("agents.kafka.offline_hint")}
          </span>
        </div>
      </div>

      {!serviceUp && !health.isLoading && (
        <Alert variant="warning">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="text-xs space-y-1">
              <div className="font-medium">{t("agents.kafka.agent_not_running")}</div>
              <div>
                <code className="bg-amber-100 px-1 rounded">
                  cd kafka-health-agent &amp;&amp; kafka-agent serve
                </code>{" "}
                (port 8004)
              </div>
            </div>
          </div>
        </Alert>
      )}

      <div ref={searchRef} className="relative">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setDropdownOpen(true);
          }}
          onFocus={() => setDropdownOpen(true)}
          placeholder={t("agents.kafka.search_placeholder")}
          className="pl-9 h-11"
        />

        {dropdownOpen && (
          <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden">
            {appsLoading ? (
              <div className="p-3 text-xs text-slate-500">{t("common.loading")}</div>
            ) : dropdownItems.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">
                {t("agents.kafka.empty_hint")}{" "}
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
                      <Workflow className="h-4 w-4 text-orange-500 shrink-0" />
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
                      {a.host ? (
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

      {selected ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <Workflow className="h-4 w-4 text-orange-600" />
                {t("agents.kafka.selected")} — {selected.name}
              </CardTitle>
              <button
                onClick={() => {
                  setSelected(null);
                  setActiveReport(null);
                }}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                {t("agents.kafka.change")}
              </button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                <KV label="Code" value={<code className="text-[10px]">{selected.code}</code>} />
                <KV label={t("applications.app_name")} value={selected.appName} />
                <KV label={t("applications.deployment.host_label")} value={selected.host ?? "—"} />
                <KV label={t("applications.deployment.port_label")} value={selected.port ?? 9092} />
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
                        {t("agents.kafka.checking")}
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 mr-1" />
                        {t("agents.kafka.run_check")}
                      </>
                    )}
                  </Button>
                </Can>
              ) : (
                <Alert variant="warning">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <div className="text-xs">
                      <div className="font-medium">{t("agents.kafka.no_host_title")}</div>
                      <div className="mt-1">{t("agents.kafka.no_host_hint")}</div>
                    </div>
                  </div>
                </Alert>
              )}

              <Link
                to={`/inventory/applications/${selected.id}`}
                className="text-xs text-slate-500 hover:text-slate-900 inline-block"
              >
                → {t("agents.kafka.view_ci")}
              </Link>
            </CardContent>
          </Card>

          {activeReport && <KafkaHealthReportView report={activeReport} />}
        </div>
      ) : (
        <KafkaInfoPanel />
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <History className="h-4 w-4" /> {t("agents.kafka.history_title")}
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
                placeholder={t("agents.kafka.history_filter_placeholder")}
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
                    <div className="col-span-3 min-w-0">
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
                    <div className="col-span-3 text-slate-500 text-[10px]">
                      brokers={h.broker_count} · topics={h.topic_count} · groups=
                      {h.consumer_group_count}
                      {h.max_lag > 0 && (
                        <span className="text-amber-700"> · lag {h.max_lag}</span>
                      )}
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

function statusDot(s: KafkaOverallStatus): string {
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

function StatusBadge({ status }: { status: KafkaOverallStatus }) {
  const palette: Record<KafkaOverallStatus, string> = {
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

function KafkaInfoPanel() {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Layers className="h-4 w-4 text-orange-600" />
          {t("agents.kafka.what_will_be_checked")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600">
          <InfoBox
            title={t("agents.kafka.info_cluster")}
            items={[
              "Cluster ID, brokers (host:port + rack)",
              "Controller broker (warn nếu null)",
              "SASL/SSL hỗ trợ qua healthCheckConfig",
            ]}
          />
          <InfoBox
            title={t("agents.kafka.info_topics")}
            items={[
              "List topics (limit 200)",
              "Partition leader, replicas, ISR",
              "Under-replicated + offline partitions",
              "RF=1 (no fault tolerance)",
            ]}
          />
          <InfoBox
            title={t("agents.kafka.info_consumer_groups")}
            items={[
              "List + describe all groups",
              "Committed offset vs end offset = lag",
              "Per-partition lag (top 50 by lag DESC)",
              "Rebalancing state",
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
