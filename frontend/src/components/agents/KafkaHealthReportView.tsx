import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Database,
  Info,
  Layers,
  Server,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import type {
  KafkaHealthReport,
  KafkaOverallStatus,
  KafkaSeverity,
} from "@/types/kafkaAgent";

const STATUS_META: Record<KafkaOverallStatus, { cls: string; Icon: typeof CheckCircle2 }> = {
  HEALTHY: { cls: "bg-emerald-100 text-emerald-700", Icon: CheckCircle2 },
  WARNING: { cls: "bg-amber-100 text-amber-800", Icon: AlertTriangle },
  CRITICAL: { cls: "bg-red-100 text-red-700", Icon: XCircle },
  UNREACHABLE: { cls: "bg-slate-200 text-slate-700", Icon: AlertCircle },
};

const SEV_META: Record<KafkaSeverity, { cls: string; Icon: typeof CheckCircle2 }> = {
  INFO: { cls: "text-blue-600", Icon: Info },
  WARNING: { cls: "text-amber-600", Icon: AlertTriangle },
  CRITICAL: { cls: "text-red-600", Icon: XCircle },
};

type TabKey = "brokers" | "topics" | "consumers";

export function KafkaHealthReportView({ report }: { report: KafkaHealthReport }) {
  const { t } = useTranslation();
  const meta = STATUS_META[report.overall_status];
  const StatusIcon = meta.Icon;
  const [tab, setTab] = useState<TabKey>("brokers");
  const [topicFilter, setTopicFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");

  const filteredTopics = report.topics.filter((t) =>
    t.name.toLowerCase().includes(topicFilter.toLowerCase()),
  );
  const filteredGroups = report.consumer_groups
    .slice()
    .sort((a, b) => b.max_lag - a.max_lag)
    .filter((g) => g.group_id.toLowerCase().includes(groupFilter.toLowerCase()));

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
        <CardTitle className="text-sm flex items-center gap-2 flex-wrap">
          <StatusIcon className="h-4 w-4" />
          {t("agents.kafka.report_title")}
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${meta.cls}`}>
            {report.overall_status}
          </span>
          <span className="font-mono text-xs text-slate-700">{report.health_score}/100</span>
          {report.cluster_id && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
              {report.cluster_id}
            </span>
          )}
        </CardTitle>
        <div className="text-[11px] text-slate-500">
          {new Date(report.checked_at).toLocaleString()} · {report.duration_ms} ms
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <Stat
            Icon={Server}
            label={t("agents.kafka.summary.brokers")}
            value={String(report.summary["broker_count"] ?? 0)}
            sub={
              report.controller_id !== null && report.controller_id !== undefined
                ? `controller=${report.controller_id}`
                : "no controller"
            }
          />
          <Stat
            Icon={Layers}
            label={t("agents.kafka.summary.topics")}
            value={String(report.summary["topic_count"] ?? 0)}
            sub={`${report.summary["partition_count"] ?? 0} ${t("agents.kafka.summary.partitions").toLowerCase()}`}
          />
          <Stat
            Icon={Users}
            label={t("agents.kafka.summary.consumer_groups")}
            value={String(report.summary["consumer_group_count"] ?? 0)}
            sub={`max lag ${report.summary["max_lag"] ?? 0}`}
          />
          <Stat
            Icon={Zap}
            label={t("agents.kafka.summary.urp") + " / " + t("agents.kafka.summary.offline")}
            value={`${report.summary["under_replicated_partitions"] ?? 0} / ${
              report.summary["offline_partitions"] ?? 0
            }`}
          />
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-200">
          <TabBtn
            active={tab === "brokers"}
            onClick={() => setTab("brokers")}
            label={`${t("agents.kafka.section.cluster")} (${report.brokers.length})`}
          />
          <TabBtn
            active={tab === "topics"}
            onClick={() => setTab("topics")}
            label={`${t("agents.kafka.section.topics")} (${report.topics.length})`}
          />
          <TabBtn
            active={tab === "consumers"}
            onClick={() => setTab("consumers")}
            label={`${t("agents.kafka.section.consumer_groups")} (${report.consumer_groups.length})`}
          />
        </div>

        {/* Brokers */}
        {tab === "brokers" && (
          <div>
            {report.brokers.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center">No brokers</div>
            ) : (
              <ul className="border border-slate-200 rounded-md overflow-hidden divide-y divide-slate-100 text-xs">
                {report.brokers.map((b) => (
                  <li key={b.node_id} className="p-2.5 flex items-center gap-3">
                    <Server className="h-4 w-4 text-cyan-600" />
                    <span className="font-mono text-slate-700">node #{b.node_id}</span>
                    <span className="text-slate-900">
                      {b.host}:{b.port}
                    </span>
                    {b.rack && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        rack={b.rack}
                      </span>
                    )}
                    {report.controller_id === b.node_id && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 ml-auto">
                        controller
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Topics */}
        {tab === "topics" && (
          <div className="space-y-2">
            <Input
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              placeholder="Filter topic name…"
              className="h-8 text-xs"
            />
            {filteredTopics.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center">No topics</div>
            ) : (
              <ul className="border border-slate-200 rounded-md overflow-hidden divide-y divide-slate-100 text-xs max-h-[420px] overflow-y-auto">
                {filteredTopics.map((tp) => {
                  const bad = tp.offline > 0 || tp.under_replicated > 0;
                  return (
                    <li key={tp.name} className="p-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        {bad ? (
                          <XCircle className="h-3.5 w-3.5 text-red-600" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        <span className="font-medium text-slate-900 truncate">{tp.name}</span>
                        {tp.internal && (
                          <span className="text-[10px] px-1 rounded bg-slate-100 text-slate-500">
                            internal
                          </span>
                        )}
                        <span className="text-[10px] text-slate-500 ml-auto">
                          P={tp.partition_count} · RF={tp.replication_factor}
                          {tp.under_replicated > 0 && (
                            <span className="text-amber-600"> · URP={tp.under_replicated}</span>
                          )}
                          {tp.offline > 0 && (
                            <span className="text-red-600"> · offline={tp.offline}</span>
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Consumer groups */}
        {tab === "consumers" && (
          <div className="space-y-2">
            <Input
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              placeholder="Filter group_id…"
              className="h-8 text-xs"
            />
            {filteredGroups.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center">No consumer groups</div>
            ) : (
              <div className="space-y-2">
                {filteredGroups.map((g) => (
                  <details
                    key={g.group_id}
                    className={`border rounded-md ${
                      g.max_lag > 100_000
                        ? "border-red-300 bg-red-50/30"
                        : g.max_lag > 10_000
                          ? "border-amber-300 bg-amber-50/30"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <summary className="cursor-pointer p-2.5 flex items-center gap-2 text-xs flex-wrap">
                      <Users className="h-3.5 w-3.5 text-slate-500" />
                      <span className="font-medium text-slate-900 truncate">{g.group_id}</span>
                      {g.state && (
                        <span className="text-[10px] px-1.5 rounded bg-slate-100 text-slate-700">
                          {g.state}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500 ml-auto">
                        members={g.members} · topics={g.topics.length} · max_lag=
                        <span
                          className={
                            g.max_lag > 100_000
                              ? "text-red-700 font-semibold"
                              : g.max_lag > 10_000
                                ? "text-amber-700 font-semibold"
                                : "text-slate-700"
                          }
                        >
                          {g.max_lag}
                        </span>{" "}
                        · total={g.total_lag}
                      </span>
                    </summary>
                    {g.per_partition.length > 0 && (
                      <div className="border-t border-slate-100 p-2">
                        <table className="w-full text-[11px] font-mono">
                          <thead>
                            <tr className="text-slate-500">
                              <th className="text-left">topic</th>
                              <th className="text-right">P</th>
                              <th className="text-right">committed</th>
                              <th className="text-right">end</th>
                              <th className="text-right">lag</th>
                            </tr>
                          </thead>
                          <tbody>
                            {g.per_partition.map((r, i) => (
                              <tr key={i} className="border-t border-slate-100">
                                <td className="truncate text-slate-700">{r.topic}</td>
                                <td className="text-right">{r.partition}</td>
                                <td className="text-right text-slate-500">
                                  {r.committed ?? "—"}
                                </td>
                                <td className="text-right text-slate-500">{r.end}</td>
                                <td
                                  className={`text-right ${
                                    r.lag > 10_000 ? "text-red-700 font-semibold" : "text-slate-700"
                                  }`}
                                >
                                  {r.lag}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </details>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Issues */}
        {report.issues.length === 0 ? (
          <div className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {t("agents.kafka.no_issues")}
          </div>
        ) : (
          <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
            {report.issues.map((it, i) => {
              const sm = SEV_META[it.severity];
              const SIcon = sm.Icon;
              return (
                <div key={i} className="flex items-start gap-2 p-2.5 text-xs">
                  <SIcon className={`h-4 w-4 mt-0.5 shrink-0 ${sm.cls}`} />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-900">
                      {it.title}{" "}
                      <span className="text-[10px] uppercase text-slate-500">[{it.category}]</span>
                    </div>
                    <div className="text-slate-600 break-all">{it.message}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({
  Icon,
  label,
  value,
  sub,
}: {
  Icon: typeof Server;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="border border-slate-200 rounded-md p-2 bg-white">
      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 uppercase">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <div className="text-sm font-semibold text-slate-900 truncate">{value}</div>
      {sub && <div className="text-[10px] text-slate-500 truncate">{sub}</div>}
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors ${
        active
          ? "border-slate-900 text-slate-900"
          : "border-transparent text-slate-500 hover:text-slate-900"
      }`}
    >
      {label}
    </button>
  );
}

/** Database icon re-export (unused but kept for parity) */
export const _DatabaseIcon = Database;
