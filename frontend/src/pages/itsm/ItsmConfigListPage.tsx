import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Activity, Trash2, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { useToast } from "@/components/ui/Toaster";
import {
  useDeleteItsmConfig,
  useItsmConfigs,
  useTestItsmConfig,
} from "@/hooks/useItsm";
import type { ItsmConfig } from "@/types/itsm";

export function ItsmConfigListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { data = [], isLoading, error } = useItsmConfigs();
  const testMut = useTestItsmConfig();
  const delMut = useDeleteItsmConfig();

  async function onTest(c: ItsmConfig) {
    try {
      await testMut.mutateAsync(c.id);
      toast.success(t("itsm.tested"));
    } catch (err) {
      toast.error(t("itsm.test_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  async function onDelete(c: ItsmConfig) {
    if (!confirm(t("common.confirm_delete", { name: c.name }))) return;
    try {
      await delMut.mutateAsync(c.id);
      toast.success(t("common.deleted"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  const columns: Column<ItsmConfig>[] = [
    { key: "code", header: t("servers.code"), cell: (c) => <span className="font-medium">{c.code}</span>, width: "10rem" },
    { key: "name", header: t("common.field.name"), cell: (c) => c.name },
    { key: "system", header: t("itsm.col_system"), cell: (c) => c.system, width: "7rem" },
    { key: "url", header: "URL", cell: (c) => <span className="font-mono text-xs">{c.baseUrl}</span> },
    {
      key: "enabled", header: t("common.field.status"), width: "8rem",
      cell: (c) => c.enabled
        ? <span className="inline-flex items-center gap-1 text-emerald-700"><Wifi className="h-3 w-3" />enabled</span>
        : <span className="inline-flex items-center gap-1 text-slate-500"><WifiOff className="h-3 w-3" />off</span>,
    },
    {
      key: "lastTest", header: "Last test", width: "10rem",
      cell: (c) => {
        if (!c.lastTestAt) return <span className="text-slate-400">—</span>;
        const color = c.lastTestStatus === "OK" ? "text-emerald-700" : "text-red-700";
        return <span className={color}>{c.lastTestStatus} · {new Date(c.lastTestAt).toLocaleString()}</span>;
      },
    },
    {
      key: "actions", header: "", width: "8rem",
      cell: (c) => (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onTest(c); }} title="Test">
            <Activity className="h-3 w-3" />
          </Button>
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(c); }}>
            <Trash2 className="h-3 w-3 text-red-600" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("itsm.configs_title")}</h1>
        <Button onClick={() => navigate("/settings/itsm/new")}>
          <Plus className="h-4 w-4 mr-1" />{t("common.create")}
        </Button>
      </div>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<ItsmConfig>
        data={data}
        columns={columns}
        rowKey={(c) => c.id}
        loading={isLoading}
        onRowClick={(c) => navigate(`/settings/itsm/${c.id}/edit`)}
      />
    </div>
  );
}
