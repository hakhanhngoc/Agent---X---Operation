import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Info,
  Network as NetworkIcon,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import type {
  AppOverallStatus,
  ApplicationHealthReport,
  AppSeverity,
  ProfileSection,
} from "@/types/appAgent";

const STATUS_META: Record<
  AppOverallStatus,
  { label: string; cls: string; Icon: typeof CheckCircle2 }
> = {
  HEALTHY: { label: "HEALTHY", cls: "bg-emerald-100 text-emerald-700", Icon: CheckCircle2 },
  WARNING: { label: "WARNING", cls: "bg-amber-100 text-amber-800", Icon: AlertTriangle },
  CRITICAL: { label: "CRITICAL", cls: "bg-red-100 text-red-700", Icon: XCircle },
  UNREACHABLE: { label: "UNREACHABLE", cls: "bg-slate-200 text-slate-700", Icon: AlertCircle },
};

const SEV_META: Record<AppSeverity, { cls: string; Icon: typeof CheckCircle2 }> = {
  INFO: { cls: "text-blue-600", Icon: Info },
  WARNING: { cls: "text-amber-600", Icon: AlertTriangle },
  CRITICAL: { cls: "text-red-600", Icon: XCircle },
};

export function AppHealthReportView({ report }: { report: ApplicationHealthReport }) {
  const { t } = useTranslation();
  const meta = STATUS_META[report.overall_status];
  const StatusIcon = meta.Icon;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm flex items-center gap-2">
          <StatusIcon className={`h-4 w-4 ${meta.cls.split(" ")[1]}`} />
          {t("agents.application.report_title")}
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${meta.cls}`}>{meta.label}</span>
          <span className="font-mono text-xs text-slate-700">{report.health_score}/100</span>
        </CardTitle>
        <div className="text-[11px] text-slate-500">
          {new Date(report.checked_at).toLocaleString()} · {report.duration_ms} ms
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Profile badge */}
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-medium text-slate-500">Profile:</span>
          <code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">{report.profile}</code>
        </div>

        {/* Probe summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {report.http_probe && (
            <ProbeBox
              icon={Globe}
              label={t("agents.application.http_probe")}
              lines={[
                `URL: ${report.http_probe.url}`,
                report.http_probe.error
                  ? `${t("common.error")}: ${report.http_probe.error}`
                  : `HTTP ${report.http_probe.status_code ?? "—"} · ${
                      report.http_probe.response_time_ms ?? "—"
                    } ms`,
              ]}
              ok={!report.http_probe.error && (report.http_probe.status_code ?? 500) < 400}
            />
          )}
          {report.tcp_probe && (
            <ProbeBox
              icon={NetworkIcon}
              label={t("agents.application.tcp_probe")}
              lines={[
                `${report.tcp_probe.host}:${report.tcp_probe.port}`,
                report.tcp_probe.open
                  ? `${t("agents.application.port_open")} · ${
                      report.tcp_probe.response_time_ms ?? "—"
                    } ms`
                  : `${t("agents.application.port_closed")}${
                      report.tcp_probe.error ? ` · ${report.tcp_probe.error}` : ""
                    }`,
              ]}
              ok={report.tcp_probe.open}
            />
          )}
        </div>

        {/* Profile-specific sections */}
        {report.sections.length > 0 && (
          <div className="space-y-2">
            {report.sections.map((s) => (
              <SectionCard key={s.key} section={s} />
            ))}
          </div>
        )}

        {/* Issues */}
        {report.issues.length === 0 ? (
          <div className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {t("agents.application.no_issues")}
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

function ProbeBox({
  icon: Icon,
  label,
  lines,
  ok,
}: {
  icon: typeof CheckCircle2;
  label: string;
  lines: string[];
  ok: boolean;
}) {
  return (
    <div
      className={`border rounded-md p-3 ${
        ok ? "border-emerald-200 bg-emerald-50/40" : "border-red-200 bg-red-50/40"
      }`}
    >
      <div className="flex items-center gap-2 mb-1.5">
        <Icon className={`h-4 w-4 ${ok ? "text-emerald-600" : "text-red-600"}`} />
        <div className="text-xs font-semibold text-slate-900">{label}</div>
      </div>
      <div className="text-[11px] text-slate-700 space-y-0.5 break-all">
        {lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
    </div>
  );
}

function SectionCard({ section }: { section: ProfileSection }) {
  const okIcon = section.ok ? (
    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
  ) : (
    <XCircle className="h-4 w-4 text-red-600" />
  );
  const entries = Object.entries(section.details ?? {});
  return (
    <div
      className={`border rounded-md p-3 ${
        section.ok ? "border-emerald-200 bg-emerald-50/30" : "border-red-200 bg-red-50/30"
      }`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2">
          {okIcon}
          <div className="text-xs font-semibold text-slate-900">{section.label}</div>
        </div>
        <div className="text-[11px] text-slate-600">{section.summary}</div>
      </div>
      {entries.length > 0 && (
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
          {entries.map(([k, v]) => (
            <div key={k} className="flex gap-2 min-w-0">
              <dt className="text-slate-500 shrink-0">{k}:</dt>
              <dd className="text-slate-800 truncate font-mono" title={renderValue(v)}>
                {renderValue(v)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function renderValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
