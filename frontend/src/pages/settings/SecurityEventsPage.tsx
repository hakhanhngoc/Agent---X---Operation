import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Shield, AlertCircle, AlertTriangle, Info, AlertOctagon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useSecurityEventList } from "@/hooks/useSecurityEvents";
import type { SecuritySeverity } from "@/types/securityEvent";

function sevIcon(s: SecuritySeverity) {
  if (s === "CRITICAL") return <AlertOctagon className="h-4 w-4 text-red-700" />;
  if (s === "ERROR") return <AlertCircle className="h-4 w-4 text-red-600" />;
  if (s === "WARNING") return <AlertTriangle className="h-4 w-4 text-amber-600" />;
  return <Info className="h-4 w-4 text-blue-500" />;
}

function sevBadge(s: SecuritySeverity): string {
  if (s === "CRITICAL") return "bg-red-100 text-red-900";
  if (s === "ERROR") return "bg-red-100 text-red-800";
  if (s === "WARNING") return "bg-amber-100 text-amber-800";
  return "bg-blue-100 text-blue-800";
}

export function SecurityEventsPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const { data, error } = useSecurityEventList(page, 50);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
        <Shield className="h-6 w-6 text-slate-500" />
        {t("security_events.title")}
      </h1>

      <p className="text-sm text-slate-600">{t("security_events.help")}</p>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-center px-3 py-2 w-12"></th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Event</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Severity</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">User</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">IP</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Target</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Khi</th>
            </tr>
          </thead>
          <tbody>
            {data?.content.map((e) => (
              <tr key={e.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 text-center">{sevIcon(e.severity)}</td>
                <td className="px-3 py-2 font-mono text-xs">{e.eventType}</td>
                <td className="px-3 py-2">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs ${sevBadge(e.severity)}`}>
                    {e.severity}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs">{e.username ?? "(system)"}</td>
                <td className="px-3 py-2 font-mono text-xs">{e.clientIp ?? "—"}</td>
                <td className="px-3 py-2 text-xs">
                  {e.targetEntity}{e.targetId && `#${e.targetId}`}
                </td>
                <td className="px-3 py-2 text-xs">{new Date(e.occurredAt).toLocaleString()}</td>
              </tr>
            ))}
            {data?.content.length === 0 && (
              <tr><td colSpan={7} className="text-center text-sm text-slate-400 py-6">
                Chưa có security event nào (chỉ log khi có hoạt động hardening fire)
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {data && data.totalPages > 1 && (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t("discovery.pagination_prev")}</Button>
          <span className="text-sm text-slate-500 self-center">{t("discovery.pagination_page", { current: page + 1, total: data.totalPages })}</span>
          <Button size="sm" variant="outline" disabled={page >= data.totalPages - 1} onClick={() => setPage((p) => p + 1)}>{t("discovery.pagination_next")}</Button>
        </div>
      )}
    </div>
  );
}
