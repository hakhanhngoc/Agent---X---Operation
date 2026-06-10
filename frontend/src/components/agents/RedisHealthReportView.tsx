import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Info,
  Server,
  XCircle,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import type {
  RedisHealthReport,
  RedisNodeReport,
  RedisNodeSection,
  RedisOverallStatus,
  RedisSeverity,
} from "@/types/redisAgent";

const STATUS_META: Record<RedisOverallStatus, { cls: string; Icon: typeof CheckCircle2 }> = {
  HEALTHY: { cls: "bg-emerald-100 text-emerald-700", Icon: CheckCircle2 },
  WARNING: { cls: "bg-amber-100 text-amber-800", Icon: AlertTriangle },
  CRITICAL: { cls: "bg-red-100 text-red-700", Icon: XCircle },
  UNREACHABLE: { cls: "bg-slate-200 text-slate-700", Icon: AlertCircle },
};

const SEV_META: Record<RedisSeverity, { cls: string; Icon: typeof CheckCircle2 }> = {
  INFO: { cls: "text-blue-600", Icon: Info },
  WARNING: { cls: "text-amber-600", Icon: AlertTriangle },
  CRITICAL: { cls: "text-red-600", Icon: XCircle },
};

export function RedisHealthReportView({ report }: { report: RedisHealthReport }) {
  const { t } = useTranslation();
  const meta = STATUS_META[report.overall_status];
  const StatusIcon = meta.Icon;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
        <CardTitle className="text-sm flex items-center gap-2 flex-wrap">
          <StatusIcon className="h-4 w-4" />
          {t("agents.redis.report_title")}
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${meta.cls}`}>
            {report.overall_status}
          </span>
          <span className="font-mono text-xs text-slate-700">{report.health_score}/100</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
            {report.deployment}
          </span>
          {report.cluster_mode && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">
              cluster
            </span>
          )}
        </CardTitle>
        <div className="text-[11px] text-slate-500">
          {new Date(report.checked_at).toLocaleString()} · {report.duration_ms} ms
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Top summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <SummaryStat
            label={t("agents.redis.summary.nodes")}
            value={`${(report.summary["reachable_nodes"] as number) ?? 0}/${
              (report.summary["total_nodes"] as number) ?? 0
            }`}
            Icon={Server}
          />
          <SummaryStat
            label={t("agents.redis.summary.memory")}
            value={String(report.summary["used_memory_human"] ?? "—")}
            sub={`peak ${String(report.summary["used_memory_peak_human"] ?? "—")}`}
            Icon={Database}
          />
          <SummaryStat
            label={t("agents.redis.summary.clients")}
            value={String(report.summary["connected_clients"] ?? "—")}
            Icon={Info}
          />
          <SummaryStat
            label={t("agents.redis.summary.ops")}
            value={`${report.summary["instantaneous_ops_per_sec"] ?? "—"}/s`}
            sub={`total ${report.summary["total_commands_processed"] ?? "—"}`}
            Icon={Zap}
          />
        </div>

        {/* Per-node */}
        {report.nodes.map((n, idx) => (
          <NodeCard key={`${n.host}-${n.port}-${idx}`} node={n} />
        ))}

        {/* Issues */}
        {report.issues.length === 0 ? (
          <div className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {t("agents.redis.no_issues")}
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

function NodeCard({ node }: { node: RedisNodeReport }) {
  const { t } = useTranslation();
  const okCls = node.reachable
    ? "border-emerald-200 bg-emerald-50/30"
    : "border-red-200 bg-red-50/30";
  return (
    <div className={`border rounded-md p-3 ${okCls}`}>
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Server
            className={`h-4 w-4 ${node.reachable ? "text-emerald-600" : "text-red-600"}`}
          />
          <div className="text-xs font-semibold text-slate-900">
            {node.host}:{node.port}
          </div>
          {node.role && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
              {node.role}
            </span>
          )}
        </div>
        {!node.reachable && (
          <span className="text-[11px] text-red-700">
            {t("agents.redis.unreachable")}: {node.error}
          </span>
        )}
      </div>

      {node.reachable && node.sections.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
          {node.sections.map((s) => (
            <SectionPill key={s.key} section={s} />
          ))}
        </div>
      )}

      {node.slowlog.length > 0 && (
        <div className="mt-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 mb-1">
            <Clock className="h-3 w-3" /> {t("agents.redis.slowlog")} ({node.slowlog.length})
          </div>
          <ul className="text-[11px] space-y-1 max-h-40 overflow-y-auto font-mono border border-slate-200 rounded-md p-1.5 bg-white">
            {node.slowlog.slice(0, 10).map((s) => (
              <li key={s.id} className="flex gap-2">
                <span className="text-slate-400 shrink-0">{s.duration_us}us</span>
                <span className="text-slate-700 truncate">{s.command}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {node.clients.length > 0 && (
        <details className="mt-2">
          <summary className="text-[11px] text-slate-600 cursor-pointer flex items-center gap-1.5">
            <Info className="h-3 w-3" /> {t("agents.redis.client_list")} ({node.clients.length})
          </summary>
          <ul className="mt-1 text-[11px] space-y-1 font-mono border border-slate-200 rounded-md p-1.5 bg-white">
            {node.clients.map((c, i) => (
              <li key={`${c.id}-${i}`} className="flex gap-2 truncate">
                <span className="text-slate-400 shrink-0">#{c.id}</span>
                <span className="text-slate-700 truncate">{c.addr ?? "?"}</span>
                <span className="text-slate-400">
                  age={c.age_seconds ?? "—"}s idle={c.idle_seconds ?? "—"}s
                </span>
                <span className="text-slate-500">{c.cmd ?? ""}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function SectionPill({ section }: { section: RedisNodeSection }) {
  const ok = section.ok;
  return (
    <details className="border border-slate-200 rounded-md bg-white">
      <summary className="cursor-pointer p-2 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          ) : (
            <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0" />
          )}
          <span className="font-medium text-slate-900">{section.label}</span>
        </div>
        <span className="text-[10px] text-slate-500 truncate">{section.summary}</span>
      </summary>
      <dl className="border-t border-slate-100 p-2 grid grid-cols-1 md:grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
        {Object.entries(section.details).map(([k, v]) => (
          <div key={k} className="flex gap-2 min-w-0">
            <dt className="text-slate-500 shrink-0">{k}:</dt>
            <dd className="text-slate-800 truncate font-mono" title={renderValue(v)}>
              {renderValue(v)}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function SummaryStat({
  label,
  value,
  sub,
  Icon,
}: {
  label: string;
  value: string;
  sub?: string;
  Icon: typeof CheckCircle2;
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

function renderValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
