import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Can } from "@/components/auth/Can";
import { useSessionList } from "@/hooks/useDiscovery";
import type { SessionStatus } from "@/types/discovery";

function statusBadge(s: SessionStatus) {
  switch (s) {
    case "COMPLETED": return "bg-emerald-100 text-emerald-800";
    case "RUNNING": return "bg-amber-100 text-amber-800";
    case "FAILED": return "bg-red-100 text-red-800";
    case "CANCELLED": return "bg-slate-100 text-slate-700";
    default: return "bg-blue-100 text-blue-800";
  }
}

export function DiscoveryListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const { data, error } = useSessionList(page, 25);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("discovery.title")}</h1>
        <Can permission="discovery.write">
          <Button onClick={() => navigate("/discovery/new")}>
            <Plus className="h-4 w-4 mr-1" />{t("discovery.new_session")}
          </Button>
        </Can>
      </div>

      <p className="text-sm text-slate-600">{t("discovery.help")}</p>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("discovery.col_name")}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Probe</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Target</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">{t("discovery.col_status")}</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Findings</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("discovery.col_created_at")}</th>
            </tr>
          </thead>
          <tbody>
            {data?.content.map((s) => {
              const total = (s.summary?.total ?? 0) as number;
              const matched = (s.summary?.matched ?? 0) as number;
              const isNew = (s.summary?.new ?? 0) as number;
              const conflicting = (s.summary?.conflicting ?? 0) as number;
              return (
                <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/discovery/${s.id}`)}>
                  <td className="px-3 py-2 font-medium">{s.name}</td>
                  <td className="px-3 py-2 text-xs"><span className="font-mono">{s.probeType}</span></td>
                  <td className="px-3 py-2 text-xs text-slate-500 truncate max-w-[18rem]">{s.targetScope ?? "—"}</td>
                  <td className="px-3 py-2 text-center">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${statusBadge(s.status)}`}>
                      {s.status === "RUNNING" && <RefreshCw className="h-3 w-3 mr-1 animate-spin" />}
                      {s.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center text-xs">
                    {total > 0 ? (
                      <div className="flex gap-1 justify-center">
                        <span className="px-1.5 rounded bg-blue-50 text-blue-700">+{isNew}</span>
                        <span className="px-1.5 rounded bg-emerald-50 text-emerald-700">~{matched}</span>
                        {conflicting > 0 && <span className="px-1.5 rounded bg-amber-50 text-amber-700">!{conflicting}</span>}
                      </div>
                    ) : "—"}
                  </td>
                  <td className="px-3 py-2 text-xs">{new Date(s.createdAt).toLocaleString()}</td>
                </tr>
              );
            })}
            {data?.content.length === 0 && (
              <tr><td colSpan={6} className="text-center text-sm text-slate-400 py-6">
                <Search className="h-4 w-4 inline mr-1" />{t("discovery.no_session")}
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
