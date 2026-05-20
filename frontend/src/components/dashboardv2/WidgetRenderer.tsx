import { Link } from "react-router-dom";
import { AlertCircle, AlertTriangle, Info } from "lucide-react";
import { useWidgetData } from "@/hooks/useDashboardsV2";
import type { Widget } from "@/types/dashboardv2";

interface Props {
  widget: Widget;
}

export function WidgetRenderer({ widget }: Props) {
  const { data, isLoading, error } = useWidgetData(widget.id);

  // KPI_CARD render text căn giữa, không cần scroll — overflow-hidden để
  // tránh scrollbar (chrome hiển thị spinner-style up/down arrows cắt mất số).
  const overflowClass = widget.widgetType === "KPI_CARD" ? "overflow-hidden" : "overflow-auto";
  return (
    <div className="bg-white border border-slate-200 rounded-md p-3 h-full flex flex-col">
      <h3 className="text-xs font-semibold text-slate-700 mb-2 truncate" title={widget.title}>{widget.title}</h3>
      <div className={`flex-1 min-h-0 ${overflowClass}`}>
        {isLoading && <div className="text-xs text-slate-400">Đang tải…</div>}
        {error && <div className="text-xs text-red-500">Lỗi: {String(error)}</div>}
        {!isLoading && !error && renderBody(widget, data)}
      </div>
    </div>
  );
}

function renderBody(widget: Widget, data: unknown) {
  switch (widget.widgetType) {
    case "KPI_CARD": return <KpiCard data={data as { value: number; unit?: string }} />;
    case "COUNT_BY_DIMENSION": return <CountByDimension data={data as { labels: string[]; values: number[] }} />;
    case "EXPIRING_LIST": return <ExpiringList rows={data as ExpiringRow[]} />;
    case "INCIDENT_LIST": return <IncidentList rows={data as IncidentRow[]} />;
    case "RECENT_ACTIVITY": return <ActivityList rows={data as ActivityRow[]} />;
    case "TEXT_BLOCK": return <TextBlock data={data as { markdown: string }} />;
  }
}

function KpiCard({ data }: { data: { value: number; unit?: string } }) {
  if (!data) return null;
  return (
    <div className="flex items-center justify-center h-full">
      <div className="text-center leading-none">
        <div className="text-3xl font-bold text-slate-900">{data.value?.toLocaleString() ?? "—"}</div>
        {data.unit && <div className="text-xs text-slate-500 mt-1">{data.unit}</div>}
      </div>
    </div>
  );
}

function CountByDimension({ data }: { data: { labels: string[]; values: number[] } }) {
  if (!data?.labels?.length) return <div className="text-xs text-slate-400">Không có dữ liệu</div>;
  const max = Math.max(...data.values, 1);
  return (
    <ul className="space-y-1.5 text-sm">
      {data.labels.map((label, i) => {
        const v = data.values[i] ?? 0;
        const pct = Math.round((v / max) * 100);
        return (
          <li key={label}>
            <div className="flex justify-between text-xs mb-0.5">
              <span className="text-slate-700 truncate">{label}</span>
              <span className="text-slate-500 ml-2">{v}</span>
            </div>
            <div className="h-2 bg-slate-100 rounded">
              <div className="h-2 bg-blue-500 rounded" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

interface ExpiringRow { type: string; id: number; code: string; name: string; expiryDate: string; daysLeft: number; }

function ExpiringList({ rows }: { rows: ExpiringRow[] }) {
  if (!rows?.length) return <div className="text-xs text-slate-400">Không có hạng mục nào sắp hết hạn</div>;
  return (
    <ul className="space-y-1 text-xs">
      {rows.map((r) => (
        <li key={`${r.type}-${r.id}`} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
          <div className="min-w-0 flex-1">
            <div className="font-medium text-slate-700 truncate">{r.name}</div>
            <div className="text-[10px] text-slate-500">{r.type} · {r.code} · {r.expiryDate}</div>
          </div>
          <span className={`shrink-0 px-1.5 py-0.5 rounded ${r.daysLeft < 0 ? "bg-red-100 text-red-800" : r.daysLeft <= 30 ? "bg-amber-100 text-amber-800" : "bg-yellow-50 text-yellow-700"}`}>
            {r.daysLeft < 0 ? `Hết ${Math.abs(r.daysLeft)}d` : `${r.daysLeft}d`}
          </span>
        </li>
      ))}
    </ul>
  );
}

interface IncidentRow { id: number; code: string; title: string; severity: string; status: string; openedAt: string; }

function IncidentList({ rows }: { rows: IncidentRow[] }) {
  if (!rows?.length) return <div className="text-xs text-slate-400">Không có incident</div>;
  return (
    <ul className="space-y-1 text-xs">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
          <div className="min-w-0 flex-1 flex items-center gap-2">
            {sevIcon(r.severity)}
            <Link to={`/incidents/${r.id}`} className="text-blue-600 hover:underline truncate">{r.title}</Link>
            <span className="text-[10px] text-slate-400 font-mono">{r.code}</span>
          </div>
          <span className={`shrink-0 px-1.5 py-0.5 rounded ${statusColor(r.status)}`}>{r.status}</span>
        </li>
      ))}
    </ul>
  );
}

function sevIcon(sev: string) {
  if (sev === "ERROR") return <AlertCircle className="h-3 w-3 text-red-600 shrink-0" />;
  if (sev === "WARNING") return <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />;
  return <Info className="h-3 w-3 text-blue-500 shrink-0" />;
}

function statusColor(s: string): string {
  if (s === "OPEN") return "bg-red-100 text-red-800";
  if (s === "INVESTIGATING") return "bg-amber-100 text-amber-800";
  if (s === "RESOLVED") return "bg-emerald-100 text-emerald-800";
  return "bg-slate-100 text-slate-700";
}

interface ActivityRow { at: string | null; user: string; action: string; entityType: string; entityId: string; }

function ActivityList({ rows }: { rows: ActivityRow[] }) {
  if (!rows?.length) return <div className="text-xs text-slate-400">Không có hoạt động</div>;
  return (
    <ul className="space-y-1 text-xs">
      {rows.map((r, i) => (
        <li key={i} className="py-1 border-b border-slate-100">
          <div><span className="font-medium">{r.user}</span> <span className="text-slate-500">{r.action}</span> <span className="font-mono">{r.entityType}#{r.entityId}</span></div>
          {r.at && <div className="text-[10px] text-slate-400">{new Date(r.at).toLocaleString()}</div>}
        </li>
      ))}
    </ul>
  );
}

function TextBlock({ data }: { data: { markdown: string } }) {
  return <pre className="text-xs whitespace-pre-wrap font-sans text-slate-700">{data?.markdown ?? ""}</pre>;
}
