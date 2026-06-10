import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Play, Download, FileText, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { reportsApi } from "@/lib/api/reports";
import { useReportRuns, useReportTemplates, useRunReport } from "@/hooks/useReports";

function statusBadge(s: string) {
  if (s === "COMPLETED") return "bg-emerald-100 text-emerald-800";
  if (s === "RUNNING") return "bg-amber-100 text-amber-800";
  if (s === "FAILED") return "bg-red-100 text-red-800";
  return "bg-slate-100 text-slate-700";
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [page, setPage] = useState(0);
  const { data: templates = [] } = useReportTemplates();
  const { data: runs, error } = useReportRuns(page, 25);
  const runMut = useRunReport();

  const onRun = async (code: string) => {
    try {
      const r = await runMut.mutateAsync({ templateCode: code });
      toast.success(t("reports.run_success"), `${r.name} — ${r.rowsCount} dòng`);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const onDownload = async (id: number, code: string) => {
    try {
      const blob = await reportsApi.download(id);
      downloadBlob(blob, `${code}-${id}.csv`);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">{t("reports.title")}</h1>

      <Can permission="report.run">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <h2 className="text-sm font-semibold mb-2">{t("reports.run_template")}</h2>
          <div className="flex flex-wrap gap-2">
            {templates.map((tpl) => (
              <Button
                key={tpl.code}
                variant="outline"
                size="sm"
                onClick={() => onRun(tpl.code)}
                disabled={runMut.isPending}
              >
                <Play className="h-3 w-3 mr-1" />{tpl.name}
              </Button>
            ))}
          </div>
        </div>
      </Can>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Template</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("reports.col_name")}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("reports.col_run_at")}</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">{t("reports.col_status")}</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">{t("reports.col_rows")}</th>
              <th className="px-3 py-2 w-24"></th>
            </tr>
          </thead>
          <tbody>
            {runs?.content.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono text-xs">{r.templateCode}</td>
                <td className="px-3 py-2"><FileText className="h-3 w-3 inline mr-1" />{r.name}</td>
                <td className="px-3 py-2 text-xs">{new Date(r.createdAt).toLocaleString()}</td>
                <td className="px-3 py-2 text-center">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${statusBadge(r.status)}`}>
                    {r.status === "RUNNING" && <RefreshCw className="h-3 w-3 mr-1 animate-spin" />}
                    {r.status}
                  </span>
                </td>
                <td className="px-3 py-2 text-center text-xs">{r.rowsCount ?? "—"}</td>
                <td className="px-3 py-2">
                  {r.status === "COMPLETED" && (
                    <Button size="sm" variant="ghost" onClick={() => onDownload(r.id, r.templateCode)}>
                      <Download className="h-3 w-3" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {runs?.content.length === 0 && (
              <tr><td colSpan={6} className="text-center text-sm text-slate-400 py-6">{t("reports.no_report")}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {runs && runs.totalPages > 1 && (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t("discovery.pagination_prev")}</Button>
          <span className="text-sm text-slate-500 self-center">{t("discovery.pagination_page", { current: page + 1, total: runs.totalPages })}</span>
          <Button size="sm" variant="outline" disabled={page >= runs.totalPages - 1} onClick={() => setPage((p) => p + 1)}>{t("discovery.pagination_next")}</Button>
        </div>
      )}
    </div>
  );
}
