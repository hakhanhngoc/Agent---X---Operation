import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CircleOff,
  Coins,
  Cpu,
  HardDrive,
  Info,
  MemoryStick,
  Network,
  Server,
} from "lucide-react";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "@/components/ui/Alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import type {
  LlmUsage,
  OverallStatus,
  ServerHealthReport,
  Severity,
} from "@/types/serverAgent";

const STATUS_STYLE: Record<OverallStatus, { icon: typeof CheckCircle2; cls: string; label: string }> = {
  HEALTHY: { icon: CheckCircle2, cls: "text-emerald-600 bg-emerald-50 border-emerald-200", label: "HEALTHY" },
  WARNING: { icon: AlertTriangle, cls: "text-amber-600 bg-amber-50 border-amber-200", label: "WARNING" },
  CRITICAL: { icon: AlertCircle, cls: "text-red-600 bg-red-50 border-red-200", label: "CRITICAL" },
  UNREACHABLE: { icon: CircleOff, cls: "text-slate-600 bg-slate-50 border-slate-200", label: "UNREACHABLE" },
};

const SEVERITY_STYLE: Record<Severity, string> = {
  CRITICAL: "bg-red-100 text-red-700 border-red-200",
  WARNING: "bg-amber-100 text-amber-700 border-amber-200",
  INFO: "bg-blue-100 text-blue-700 border-blue-200",
};

const APPROVE_STYLE: Record<"L1" | "L2" | "L3", string> = {
  L1: "bg-slate-100 text-slate-700",
  L2: "bg-amber-100 text-amber-700",
  L3: "bg-red-100 text-red-700",
};

function scoreColor(score: number): string {
  if (score >= 90) return "text-emerald-600";
  if (score >= 70) return "text-amber-600";
  if (score >= 40) return "text-orange-600";
  return "text-red-600";
}

export function HealthReportView({ report }: { report: ServerHealthReport }) {
  const status = STATUS_STYLE[report.overall_status];
  const Icon = status.icon;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-md border ${status.cls}`}>
                <Icon className="h-6 w-6" />
              </div>
              <div>
                <div className="font-semibold text-slate-900">
                  {report.hostname ?? report.server_ip}{" "}
                  <span className="text-slate-500 font-normal">({report.server_ip})</span>
                </div>
                <div className="text-xs text-slate-500">
                  {new Date(report.check_timestamp).toLocaleString()} · {report.check_duration_seconds.toFixed(1)}s
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className={`text-3xl font-bold ${scoreColor(report.health_score)}`}>
                {report.health_score}
                <span className="text-base font-normal text-slate-500">/100</span>
              </div>
              <div className={`inline-block px-2 py-0.5 text-xs font-semibold rounded border ${status.cls}`}>
                {status.label}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {report.collection_errors.length > 0 && (
        <Alert variant="warning">
          <div className="font-medium mb-1">Lỗi thu thập ({report.collection_errors.length}):</div>
          <ul className="list-disc pl-5 text-xs space-y-1">
            {report.collection_errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}

      {report.llm_analysis_summary && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2 justify-between">
              <span className="flex items-center gap-2">
                <Info className="h-4 w-4" /> General Analysis (AI)
              </span>
              {report.llm_usage && <LlmUsageBadge usage={report.llm_usage} />}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AnalysisSummary
              text={report.llm_analysis_summary}
              overallStatus={report.overall_status}
              issueCategories={new Set(report.issues.map((i) => i.category.toUpperCase()))}
            />
          </CardContent>
        </Card>
      )}

      {report.issues.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Issues ({report.issues.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {report.issues.map((issue, i) => (
              <div key={i} className="border border-slate-200 rounded-md p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${SEVERITY_STYLE[issue.severity]}`}
                      >
                        {issue.severity}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">{issue.category}</span>
                    </div>
                    <div className="font-medium text-sm text-slate-900">{issue.title}</div>
                    <div className="text-xs text-slate-600 mt-1">{issue.detail}</div>
                    {issue.evidence.length > 0 && (
                      <ul className="text-xs text-slate-500 mt-1.5 list-disc pl-5">
                        {issue.evidence.map((ev, j) => (
                          <li key={j}>{ev}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="text-right text-xs text-slate-500 shrink-0">
                    <div className="font-mono text-slate-900">{issue.metric_value}</div>
                    <div>{issue.threshold}</div>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {report.recommendations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Recommendations ({report.recommendations.length}) — cần human approve</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {report.recommendations.map((r, i) => (
              <div key={i} className="border border-slate-200 rounded-md p-3">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                    #{r.priority}
                  </span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${APPROVE_STYLE[r.requires_approval_level]}`}>
                    {r.requires_approval_level}
                  </span>
                  <span className="font-medium text-sm text-slate-900 flex-1">{r.action}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-slate-500 font-medium">Lý do</div>
                    <div className="text-slate-700">{r.reason}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-medium">Rollback</div>
                    <div className="text-slate-700">{r.rollback_plan}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-medium">Nếu áp dụng</div>
                    <div className="text-slate-700">{r.risk_if_done}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-medium">Nếu bỏ qua</div>
                    <div className="text-slate-700">{r.risk_if_not_done}</div>
                  </div>
                </div>
                {r.commands.length > 0 && (
                  <pre className="mt-2 bg-slate-900 text-slate-100 text-xs p-2 rounded overflow-x-auto">
                    {r.commands.join("\n")}
                  </pre>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {report.trend_analysis && report.trend_analysis.trends.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Trend 10 ngày</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {report.trend_analysis.anomalies.length > 0 && (
              <Alert variant="warning">
                <div className="text-xs space-y-1">
                  {report.trend_analysis.anomalies.map((a, i) => (
                    <div key={i}>{a}</div>
                  ))}
                </div>
              </Alert>
            )}
            <div className="space-y-1">
              {report.trend_analysis.trends.map((t, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-slate-500 w-48 shrink-0 truncate">{t.metric_name}</span>
                  <span className="font-medium text-slate-700">{t.direction}</span>
                  <span className="text-slate-600 flex-1">{t.summary}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {report.llm_usage && <LlmUsageCard usage={report.llm_usage} />}

      <details className="text-xs">
        <summary className="cursor-pointer text-slate-500 hover:text-slate-700">
          Xem current metrics chi tiết (JSON)
        </summary>
        <pre className="mt-2 bg-slate-50 border border-slate-200 rounded p-2 overflow-x-auto text-[10px]">
          {JSON.stringify(report.current_metrics, null, 2)}
        </pre>
      </details>
    </div>
  );
}

function LlmUsageBadge({ usage }: { usage: LlmUsage }) {
  const { t } = useTranslation();
  if (usage.skipped) {
    const label =
      usage.skip_reason === "llm_disabled"
        ? "LLM disabled"
        : usage.skip_reason === "all_retries_failed"
        ? t("agents.report.llm_error_fallback")
        : usage.skip_reason === "unreachable"
        ? t("agents.report.skip_unreachable")
        : "LLM skipped";
    return (
      <span className="text-[10px] font-normal text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
        {label}
      </span>
    );
  }
  return (
    <span
      className="text-[10px] font-normal text-slate-600 bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1"
      title={`input ${usage.input_tokens} + output ${usage.output_tokens}`}
    >
      <Coins className="h-3 w-3" />
      {usage.total_tokens.toLocaleString()} tok
      {usage.estimated_cost_usd != null && ` · $${usage.estimated_cost_usd.toFixed(5)}`}
    </span>
  );
}

function LlmUsageCard({ usage }: { usage: LlmUsage }) {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <Coins className="h-4 w-4" /> LLM Token Usage
        </CardTitle>
      </CardHeader>
      <CardContent>
        {usage.skipped ? (
          <div className="text-xs text-slate-600">
            LLM call đã bị skip ·{" "}
            <span className="font-mono">
              {usage.skip_reason ?? "unknown"}
            </span>
            . Không tốn token.
            {usage.skip_reason === "llm_disabled" && (
              <div className="mt-1 text-slate-500">
                Bật/tắt qua env <code>LLM_DISABLED</code> ở Python agent.
              </div>
            )}
            {usage.skip_reason === "all_retries_failed" && (
              <div className="mt-1 text-slate-500">
                Đã thử {usage.attempts} lần, không lần nào trả JSON hợp lệ. Report dùng fallback deterministic.
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <UsageStat label="Input" value={usage.input_tokens.toLocaleString()} suffix="tok" />
            <UsageStat label="Output" value={usage.output_tokens.toLocaleString()} suffix="tok" />
            <UsageStat
              label="Total"
              value={usage.total_tokens.toLocaleString()}
              suffix="tok"
              highlight
            />
            <UsageStat
              label={t("agents.report.estimated_cost")}
              value={
                usage.estimated_cost_usd != null
                  ? `$${usage.estimated_cost_usd.toFixed(5)}`
                  : "—"
              }
              suffix=""
              highlight
            />
            {usage.model && (
              <div className="col-span-full text-[10px] text-slate-500">
                Model: <span className="font-mono">{usage.model}</span> · Attempts: {usage.attempts}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function UsageStat({
  label,
  value,
  suffix,
  highlight,
}: {
  label: string;
  value: string;
  suffix: string;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-md border p-2 ${highlight ? "bg-slate-50 border-slate-300" : "border-slate-200"}`}>
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-base font-semibold text-slate-900">
        {value}
        {suffix && <span className="text-xs font-normal text-slate-500 ml-1">{suffix}</span>}
      </div>
    </div>
  );
}

// ─── Analysis summary parsing + rendering ──────────────────────────────

type MetricCategory = "CPU" | "RAM" | "DISK" | "NETWORK" | "PROCESS" | "SYSTEM";

interface MetricDef {
  category: MetricCategory;
  Icon: ComponentType<{ className?: string }>;
}

// Match từ khoá tiếng Việt + Anh. Order matters (longer/more specific trước).
const METRIC_KEYWORDS: Array<{ patterns: string[]; def: MetricDef }> = [
  { patterns: ["bộ nhớ", "memory", "ram", "swap"], def: { category: "RAM", Icon: MemoryStick } },
  { patterns: ["ổ đĩa", "đĩa", "disk", "iowait", "i/o", "io wait"], def: { category: "DISK", Icon: HardDrive } },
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
  // Tách theo dấu chấm/!/? + space, hoặc newline. Giữ nguyên nội dung sentence (không có dấu cuối).
  return text
    .split(/(?:[.!?](?:\s+|$))|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function AnalysisSummary({
  text,
  overallStatus,
  issueCategories,
}: {
  text: string;
  overallStatus: OverallStatus;
  issueCategories: Set<string>;
}) {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return null;

  const [headlineRaw, ...rest] = sentences;
  const isAbnormalOverall = overallStatus !== "HEALTHY";

  return (
    <div className="space-y-3">
      {/* Headline — bold, centered, red nếu overall abnormal */}
      <div
        className={`text-center text-base font-bold flex items-center justify-center gap-2 ${
          isAbnormalOverall ? "text-red-600" : "text-slate-900"
        }`}
      >
        {isAbnormalOverall && <AlertTriangle className="h-5 w-5 shrink-0" />}
        <span>{headlineRaw}.</span>
      </div>

      {/* Per-metric lines */}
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
