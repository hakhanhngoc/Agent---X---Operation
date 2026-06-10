import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Wifi, WifiOff, Search, Trash2, Activity } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { useToast } from "@/components/ui/Toaster";
import {
  useAutoMatchSource,
  useDeleteMonitoringSource,
  useMonitoringSources,
  useTestMonitoringSource,
} from "@/hooks/useMonitoring";
import type { MonitoringSource } from "@/types/monitoring";

export function MonitoringSourceListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { data = [], isLoading, error } = useMonitoringSources();
  const deleteMut = useDeleteMonitoringSource();
  const testMut = useTestMonitoringSource();
  const autoMatch = useAutoMatchSource();

  async function onTest(s: MonitoringSource) {
    try {
      await testMut.mutateAsync(s.id);
      toast.success(t("monitoring.tested"));
    } catch (err) {
      toast.error(t("monitoring.test_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  async function onAutoMatch(s: MonitoringSource) {
    try {
      const r = await autoMatch.mutateAsync(s.id);
      toast.success(
        t("monitoring.auto_match_done"),
        `${r.created} link mới / ${r.totalTargets} target. Ambiguous: ${r.ambiguous}, unmatched: ${r.unmatched.length}.`
      );
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  async function onDelete(s: MonitoringSource) {
    if (!confirm(t("common.confirm_delete", { name: s.name }))) return;
    try {
      await deleteMut.mutateAsync(s.id);
      toast.success(t("common.deleted"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  const columns: Column<MonitoringSource>[] = [
    { key: "code", header: t("servers.code"), cell: (s) => <span className="font-medium">{s.code}</span>, width: "10rem" },
    { key: "name", header: t("common.field.name"), cell: (s) => s.name },
    { key: "type", header: t("common.field.type"), cell: (s) => s.type, width: "7rem" },
    { key: "url", header: "URL", cell: (s) => <span className="font-mono text-xs">{s.baseUrl}</span> },
    {
      key: "enabled", header: t("common.field.status"), width: "8rem",
      cell: (s) => s.enabled
        ? <span className="inline-flex items-center gap-1 text-emerald-700"><Wifi className="h-3 w-3" />enabled</span>
        : <span className="inline-flex items-center gap-1 text-slate-500"><WifiOff className="h-3 w-3" />off</span>,
    },
    {
      key: "lastPoll", header: "Last poll", width: "10rem",
      cell: (s) => {
        if (!s.lastPollAt) return <span className="text-slate-400">—</span>;
        const color = s.lastPollStatus === "OK" ? "text-emerald-700" : s.lastPollStatus === "FAILED" ? "text-red-700" : "text-slate-500";
        return <span className={color}>{s.lastPollStatus} · {new Date(s.lastPollAt).toLocaleString()}</span>;
      },
    },
    {
      key: "actions", header: "", width: "12rem",
      cell: (s) => (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onTest(s); }} title="Test">
            <Activity className="h-3 w-3" />
          </Button>
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onAutoMatch(s); }} title="Auto-match">
            <Search className="h-3 w-3" />
          </Button>
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(s); }}>
            <Trash2 className="h-3 w-3 text-red-600" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("monitoring.sources_title")}</h1>
        <Button onClick={() => navigate("/settings/monitoring/new")}>
          <Plus className="h-4 w-4 mr-1" />{t("common.create")}
        </Button>
      </div>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<MonitoringSource>
        data={data}
        columns={columns}
        rowKey={(s) => s.id}
        loading={isLoading}
        onRowClick={(s) => navigate(`/settings/monitoring/${s.id}/edit`)}
      />
    </div>
  );
}
