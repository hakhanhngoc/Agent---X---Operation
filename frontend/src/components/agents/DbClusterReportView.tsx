/**
 * View component cho DatabaseClusterHealthReport.
 *
 * Render: cluster status header → cluster issues → topology summary →
 * per-node cards (status, score, issues, OS↔DB correlations) → recommendations.
 */

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  GitBranch,
  HardDrive,
  Info,
  Layers,
  Link2,
  Lock,
  MemoryStick,
  Network,
  Server,
  ShieldAlert,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import type {
  ClusterStatus,
  CrossNodeCorrelation,
  DatabaseClusterHealthReport,
  DbClusterIssue,
  DbRecommendation,
  NodeHealthReport,
  OSDBCorrelation,
  TopologyAnalysis,
} from "@/types/dbAgent";

function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded ${
        className ?? "bg-slate-100 text-slate-700"
      }`}
    >
      {children}
    </span>
  );
}

function ClusterStatusBanner({ status }: { status: ClusterStatus }) {
  const { t } = useTranslation();
  const palette = {
    HEALTHY: { bg: "bg-emerald-50", text: "text-emerald-700", icon: CheckCircle2 },
    DEGRADED: { bg: "bg-amber-50", text: "text-amber-700", icon: AlertTriangle },
    CRITICAL: { bg: "bg-red-50", text: "text-red-700", icon: XCircle },
    SPLIT_BRAIN: { bg: "bg-red-100", text: "text-red-800", icon: ShieldAlert },
    PARTIAL_DOWN: { bg: "bg-orange-50", text: "text-orange-700", icon: AlertTriangle },
    DOWN: { bg: "bg-slate-900", text: "text-white", icon: XCircle },
  } as const;
  const cfg = palette[status.status] ?? palette.CRITICAL;
  const Icon = cfg.icon;
  return (
    <div className={`rounded-lg p-4 ${cfg.bg} ${cfg.text}`}>
      <div className="flex items-start gap-3">
        <Icon className="h-6 w-6 shrink-0 mt-0.5" />
        <div className="flex-1">
          <div className="text-lg font-bold">Cluster status: {status.status}</div>
          <div className="text-sm mt-1">
            Nodes: {status.available_nodes}/{status.total_nodes}
            {status.quorum_ok != null && (
              <>
                {" · "}
                Quorum: {status.quorum_ok ? "OK" : t("agents.report.quorum_lost")}
              </>
            )}
            {status.data_loss_risk && (
              <>
                {" · "}
                <span className="font-semibold">{t("agents.report.data_loss_risk")}</span>
              </>
            )}
          </div>
          <div className="text-xs mt-2 opacity-90">{status.service_impact}</div>
        </div>
      </div>
    </div>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 80
      ? "bg-emerald-100 text-emerald-700"
      : score >= 60
      ? "bg-amber-100 text-amber-700"
      : "bg-red-100 text-red-700";
  return (
    <span className={`text-2xl font-mono font-bold px-3 py-1 rounded ${color}`}>
      {score}
      <span className="text-sm font-normal opacity-60">/100</span>
    </span>
  );
}

function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, string> = {
    CRITICAL: "bg-red-100 text-red-700",
    WARNING: "bg-amber-100 text-amber-700",
    INFO: "bg-blue-100 text-blue-700",
  };
  return (
    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${map[severity] ?? ""}`}>
      {severity}
    </span>
  );
}

function ClusterIssuesSection({ issues }: { issues: DbClusterIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Layers className="h-4 w-4" /> Cluster-level Issues ({issues.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {issues.map((i, idx) => (
            <li key={idx} className="border-l-4 border-slate-200 pl-3 py-1">
              <div className="flex items-center gap-2 flex-wrap">
                <SeverityBadge severity={i.severity} />
                <span className="text-xs text-slate-500">{i.category}</span>
                <span className="text-sm font-medium">{i.title}</span>
              </div>
              <div className="text-xs text-slate-600 mt-1">{i.detail}</div>
              {i.affected_nodes && i.affected_nodes.length > 0 && (
                <div className="text-[11px] text-slate-500 mt-1">
                  Nodes: {i.affected_nodes.join(", ")}
                </div>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function TopologySection({ ta }: { ta: TopologyAnalysis }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <GitBranch className="h-4 w-4" /> Topology Analysis — {ta.topology_type}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-xs">
        <div>
          Replication:{" "}
          {ta.replication_healthy ? (
            <Badge className="bg-emerald-100 text-emerald-700">HEALTHY</Badge>
          ) : (
            <Badge className="bg-red-100 text-red-700">ISSUE</Badge>
          )}
        </div>
        {ta.replication_issues.length > 0 && (
          <ul className="ml-4 list-disc text-slate-600">
            {ta.replication_issues.map((iss, idx) => (
              <li key={idx}>{iss}</li>
            ))}
          </ul>
        )}
        {ta.pg_replication && (
          <PgReplicationDetails pg={ta.pg_replication as Record<string, unknown>} />
        )}
        {ta.mysql_replication && (
          <MysqlReplicationDetails my={ta.mysql_replication as Record<string, unknown>} />
        )}
        {ta.galera && <GaleraDetails g={ta.galera as Record<string, unknown>} />}
      </CardContent>
    </Card>
  );
}

function PgReplicationDetails({ pg }: { pg: Record<string, unknown> }) {
  const replicas = (pg.replica_details as Array<Record<string, unknown>>) ?? [];
  const slots = (pg.replication_slots as Array<Record<string, unknown>>) ?? [];
  return (
    <div className="space-y-1 text-xs">
      <div className="font-medium text-slate-700 mt-2">PG Replication</div>
      <div>Primary: {String(pg.primary_host ?? "—")}</div>
      <div>WAL senders: {String(pg.wal_sender_count ?? 0)}</div>
      <div>Replicas: {replicas.length}</div>
      <div>Inactive slots: {String(pg.inactive_slots ?? 0)}</div>
      {replicas.length > 0 && (
        <ul className="ml-4 list-disc text-slate-600">
          {replicas.map((r, idx) => (
            <li key={idx}>
              {String(r.host)} ({String(r.sync_state)}) lag={String(r.replay_lag_seconds ?? "—")}s
              state={String(r.state)}
            </li>
          ))}
        </ul>
      )}
      {slots.length > 0 && (
        <div className="ml-4 text-slate-500">
          Slots: {slots.map((s) => String(s.slot_name)).join(", ")}
        </div>
      )}
    </div>
  );
}

function MysqlReplicationDetails({ my }: { my: Record<string, unknown> }) {
  const replicas = (my.replica_details as Array<Record<string, unknown>>) ?? [];
  return (
    <div className="space-y-1 text-xs">
      <div className="font-medium text-slate-700 mt-2">MySQL Replication ({String(my.topology_type)})</div>
      <div>Master: {String(my.master_host ?? "—")}</div>
      <div>GTID mode: {String(my.gtid_mode ?? "OFF")}</div>
      <div>Semisync master: {String(my.semisync_master_enabled ?? false)}</div>
      {replicas.length > 0 && (
        <ul className="ml-4 list-disc text-slate-600">
          {replicas.map((r, idx) => (
            <li key={idx}>
              {String(r.host)} IO={String(r.io_running)} SQL={String(r.sql_running)}
              {" "}behind={String(r.seconds_behind_source ?? "—")}s
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GaleraDetails({ g }: { g: Record<string, unknown> }) {
  const { t } = useTranslation();
  const nodes = (g.node_details as Array<Record<string, unknown>>) ?? [];
  return (
    <div className="space-y-1 text-xs">
      <div className="font-medium text-slate-700 mt-2">Galera Cluster</div>
      <div>Cluster: {String(g.cluster_name ?? "—")}</div>
      <div>
        Size: {String(g.cluster_size ?? 0)}/{String(g.expected_size ?? 0)}{" "}
        {g.quorum_ok ? "(quorum OK)" : "(QUORUM LOST)"}
      </div>
      {Boolean(g.split_brain_detected) && (
        <div className="font-bold text-red-700">{t("agents.report.split_brain_detected")}</div>
      )}
      {nodes.length > 0 && (
        <ul className="ml-4 list-disc text-slate-600">
          {nodes.map((n, idx) => (
            <li key={idx}>
              {String(n.host)} state={String(n.state)} fc={String(n.flow_control_paused)} lag_seqno=
              {String(n.lag_seqno)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NodeCard({ n }: { n: NodeHealthReport }) {
  const palette = {
    HEALTHY: "border-emerald-200 bg-emerald-50",
    WARNING: "border-amber-200 bg-amber-50",
    CRITICAL: "border-red-200 bg-red-50",
    UNREACHABLE: "border-slate-300 bg-slate-100",
  }[n.node_status];

  return (
    <div className={`rounded-lg border ${palette} p-3 text-xs space-y-2`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <div className="font-medium text-slate-900 truncate">
              {n.node_name ?? n.node_host}
            </div>
            <div className="text-[10px] text-slate-500 truncate">{n.node_host}</div>
          </div>
        </div>
        <ScoreBadge score={n.node_health_score} />
      </div>
      <div className="flex items-center gap-2 flex-wrap text-[11px]">
        <Badge>{n.node_status}</Badge>
        <span className="text-slate-500">role: {n.detected_role ?? n.role}</span>
        {n.role_mismatch && <Badge className="bg-amber-100 text-amber-700">role_mismatch</Badge>}
        {n.db_version && <span className="text-slate-500">v{n.db_version}</span>}
      </div>

      {n.issues.length > 0 && (
        <div className="space-y-1">
          <div className="font-medium text-slate-700">Issues ({n.issues.length})</div>
          <ul className="ml-3 list-disc">
            {n.issues.slice(0, 5).map((i, idx) => (
              <li key={idx}>
                <SeverityBadge severity={i.severity} /> {i.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      {n.os_db_correlations.length > 0 && (
        <div className="space-y-1">
          <div className="font-medium text-slate-700 flex items-center gap-1">
            <Zap className="h-3 w-3" /> OS↔DB ({n.os_db_correlations.length})
          </div>
          <ul className="ml-3 list-disc text-slate-600">
            {n.os_db_correlations.slice(0, 3).map((c, idx) => (
              <li key={idx}>
                {c.os_issue} → {c.db_symptom}
                <div className="text-slate-500">{c.explanation}</div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {n.collection_errors && n.collection_errors.length > 0 && (
        <div className="text-[10px] text-amber-700">
          Errors: {n.collection_errors.slice(0, 2).join("; ")}
        </div>
      )}
    </div>
  );
}

function CorrelationsSection({
  os_db,
  cross,
}: {
  os_db: OSDBCorrelation[];
  cross: CrossNodeCorrelation[];
}) {
  if (os_db.length === 0 && cross.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Zap className="h-4 w-4" /> Correlations
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        {cross.length > 0 && (
          <div>
            <div className="font-medium text-slate-700 mb-1">Cross-node patterns</div>
            <ul className="space-y-1.5">
              {cross.map((c, idx) => (
                <li key={idx} className="border-l-2 border-slate-200 pl-2">
                  <SeverityBadge severity={c.severity} /> {c.pattern}
                  <div className="text-slate-600 mt-0.5">{c.explanation}</div>
                  <div className="text-slate-500 mt-0.5">
                    Nodes: {c.affected_nodes.join(", ")} · likely: {c.likely_cause}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {os_db.length > 0 && (
          <div>
            <div className="font-medium text-slate-700 mb-1">OS↔DB ({os_db.length})</div>
            <ul className="space-y-1.5">
              {os_db.slice(0, 8).map((c, idx) => (
                <li key={idx} className="border-l-2 border-slate-200 pl-2">
                  <SeverityBadge severity={c.severity} /> {c.node_host}
                  <div className="text-slate-600 mt-0.5">
                    {c.os_issue} → {c.db_symptom}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {c.correlation_type} · {c.explanation}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RecommendationsSection({ recs }: { recs: DbRecommendation[] }) {
  const { t } = useTranslation();
  if (recs.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Sparkles className="h-4 w-4" /> Đề xuất xử lý ({recs.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3 text-xs">
          {recs.map((r, idx) => (
            <li key={idx} className="border border-slate-200 rounded p-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900">#{r.priority}</span>
                <Badge>{r.scope}</Badge>
                <Badge>{r.layer}</Badge>
                <Badge className="bg-slate-100 text-slate-700">{r.requires_approval_level}</Badge>
                {r.target_node && (
                  <span className="text-[11px] text-slate-500">node: {r.target_node}</span>
                )}
                {r.requires_maintenance_window && (
                  <Badge className="bg-amber-100 text-amber-700">{t("agents.report.needs_mtw")}</Badge>
                )}
              </div>
              <div className="mt-2 font-medium text-slate-900">{r.action}</div>
              <div className="mt-1 text-slate-600">
                <span className="font-medium">{t("agents.report.reason_label")} </span>{r.reason}
              </div>
              <div className="mt-1 text-slate-600">
                <span className="font-medium">{t("agents.report.risk_if_done_label")} </span>{r.risk_if_done}
              </div>
              <div className="mt-1 text-slate-600">
                <span className="font-medium">{t("agents.report.risk_if_not_done_label")} </span>{r.risk_if_not_done}
              </div>
              {r.rollback_plan && (
                <div className="mt-1 text-slate-600">
                  <span className="font-medium">Rollback: </span>{r.rollback_plan}
                </div>
              )}
              {r.sql_commands && r.sql_commands.length > 0 && (
                <pre className="mt-2 bg-slate-900 text-emerald-200 p-2 rounded text-[10px] overflow-x-auto">
                  {r.sql_commands.join("\n")}
                </pre>
              )}
              {r.os_commands && r.os_commands.length > 0 && (
                <pre className="mt-2 bg-slate-900 text-cyan-200 p-2 rounded text-[10px] overflow-x-auto">
                  {r.os_commands.join("\n")}
                </pre>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function LlmUsageCard({ usage }: { usage: NonNullable<DatabaseClusterHealthReport["llm_usage"]> }) {
  if (usage.skipped) {
    return (
      <div className="text-[11px] text-slate-500">
        LLM skipped — {usage.skip_reason}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-4 gap-2 text-xs">
      <Stat label="Input" value={usage.input_tokens.toLocaleString()} />
      <Stat label="Output" value={usage.output_tokens.toLocaleString()} />
      <Stat label="Total" value={usage.total_tokens.toLocaleString()} />
      <Stat
        label="Cost USD"
        value={usage.estimated_cost_usd != null ? `$${usage.estimated_cost_usd.toFixed(6)}` : "—"}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-slate-50 rounded p-2">
      <div className="text-[10px] text-slate-500">{label}</div>
      <div className="font-mono font-medium">{value}</div>
    </div>
  );
}

export function DbClusterReportView({ report }: { report: DatabaseClusterHealthReport }) {
  return (
    <div className="space-y-4">
      {/* Header */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-4 mb-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Database className="h-5 w-5 text-blue-600" />
                <h2 className="text-lg font-bold">{report.cluster_name}</h2>
              </div>
              <div className="text-xs text-slate-500">
                {report.db_type} · {report.topology} · {report.environment} ·{" "}
                {new Date(report.check_timestamp).toLocaleString()} ·{" "}
                {report.check_duration_seconds.toFixed(1)}s
              </div>
            </div>
            <ScoreBadge score={report.cluster_health_score} />
          </div>
          <ClusterStatusBanner status={report.cluster_status} />
        </CardContent>
      </Card>

      {/* General Analysis (AI) */}
      {report.llm_analysis_summary && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <Sparkles className="h-4 w-4" /> General Analysis (AI)
            </CardTitle>
            {report.llm_usage && !report.llm_usage.skipped && (
              <span className="text-[10px] text-slate-500">
                {report.llm_usage.model} · {report.llm_usage.total_tokens.toLocaleString()} tokens
              </span>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            <ClusterAnalysisSummary
              text={report.llm_analysis_summary}
              clusterStatus={report.cluster_status.status}
              issueCategories={
                new Set([
                  ...report.cluster_issues.map((i) => i.category.toUpperCase()),
                  ...report.node_reports.flatMap((n) =>
                    n.issues.map((i) => i.category.toUpperCase())
                  ),
                ])
              }
            />
            {report.llm_usage && <LlmUsageCard usage={report.llm_usage} />}
          </CardContent>
        </Card>
      )}

      {/* Cluster issues */}
      <ClusterIssuesSection issues={report.cluster_issues} />

      {/* Topology */}
      {report.topology_analysis && <TopologySection ta={report.topology_analysis} />}

      {/* Per-node */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Server className="h-4 w-4" /> Per-node reports ({report.node_reports.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {report.node_reports.map((n) => (
              <NodeCard key={n.node_host} n={n} />
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Correlations */}
      <CorrelationsSection
        os_db={report.os_db_correlations}
        cross={report.cross_node_correlations}
      />

      {/* Recommendations */}
      <RecommendationsSection recs={report.recommendations} />
    </div>
  );
}

// ─── Analysis summary parsing + rendering ──────────────────────────────

interface MetricDef {
  category: string;
  Icon: ComponentType<{ className?: string }>;
}

// Cover cả metric DB (REPLICATION, LOCKS, CONNECTIONS, GALERA, CACHE) + OS metrics
const METRIC_KEYWORDS: Array<{ patterns: string[]; def: MetricDef }> = [
  { patterns: ["replication", "replica", "lag", "wal", "binlog", "gtid"], def: { category: "REPLICATION", Icon: GitBranch } },
  { patterns: ["lock", "blocking", "khóa", "lock wait"], def: { category: "LOCKS", Icon: Lock } },
  { patterns: ["connection", "session", "max_conn", "phiên", "kết nối"], def: { category: "CONNECTIONS", Icon: Link2 } },
  { patterns: ["galera", "wsrep", "flow control", "split-brain", "split brain"], def: { category: "GALERA", Icon: Layers } },
  { patterns: ["cache", "buffer pool", "hit ratio", "shared_buffers"], def: { category: "CACHE", Icon: Zap } },
  { patterns: ["bộ nhớ", "memory", "ram", "swap"], def: { category: "RAM", Icon: MemoryStick } },
  { patterns: ["ổ đĩa", "đĩa", "disk", "iowait", "i/o", "io wait", "tablespace"], def: { category: "DISK", Icon: HardDrive } },
  { patterns: ["mạng", "network", "tcp", "interface"], def: { category: "NETWORK", Icon: Network } },
  { patterns: ["tiến trình", "process", "zombie"], def: { category: "PROCESS", Icon: Activity } },
  { patterns: ["cpu", "load avg", "tải", "load"], def: { category: "CPU", Icon: Cpu } },
  { patterns: ["hệ thống", "system", "uptime", "kernel", "syslog"], def: { category: "SYSTEM", Icon: Server } },
];

function detectMetric(line: string): MetricDef | null {
  const lower = line.toLowerCase();
  for (const { patterns, def } of METRIC_KEYWORDS) {
    if (patterns.some((p) => lower.includes(p))) return def;
  }
  return null;
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?:[.!?](?:\s+|$))|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function ClusterAnalysisSummary({
  text,
  clusterStatus,
  issueCategories,
}: {
  text: string;
  clusterStatus: string;
  issueCategories: Set<string>;
}) {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return null;

  const [headlineRaw, ...rest] = sentences;
  const isAbnormalOverall = clusterStatus !== "HEALTHY";

  return (
    <div className="space-y-3">
      <div
        className={`text-center text-base font-bold flex items-center justify-center gap-2 ${
          isAbnormalOverall ? "text-red-600" : "text-slate-900"
        }`}
      >
        {isAbnormalOverall && <AlertTriangle className="h-5 w-5 shrink-0" />}
        <span>{headlineRaw}.</span>
      </div>

      {rest.length > 0 && (
        <ul className="space-y-2 pt-2 border-t border-slate-100">
          {rest.map((line, idx) => {
            const metric = detectMetric(line);
            const lineAbnormal = metric ? issueCategories.has(metric.category) : false;
            const Icon = metric?.Icon ?? Info;
            return (
              <li
                key={idx}
                className={`flex items-start gap-2 text-sm ${
                  lineAbnormal ? "text-red-600 font-medium" : "text-slate-700"
                }`}
              >
                {lineAbnormal ? (
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" />
                ) : (
                  <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${
                    metric ? "text-slate-500" : "text-slate-400"
                  }`} />
                )}
                <span>{line}.</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
