import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, LayoutDashboard, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { useDashboardList, useDeleteDashboard } from "@/hooks/useDashboardsV2";
import type { Dashboard } from "@/types/dashboardv2";

export function DashboardListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: dashboards = [], error } = useDashboardList();
  const deleteMut = useDeleteDashboard();

  const onDelete = async (d: Dashboard) => {
    if (!confirm(t("common.confirm_delete", { name: d.name }))) return;
    try {
      await deleteMut.mutateAsync(d.id);
      toast.success(t("common.deleted"), d.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("dashboards.title")}</h1>
        <Can permission="dashboard.write">
          <Button onClick={() => navigate("/dashboards/new")}>
            <Plus className="h-4 w-4 mr-1" />{t("common.create")}
          </Button>
        </Can>
      </div>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {dashboards.map((d) => (
          <div
            key={d.id}
            className="bg-white border border-slate-200 rounded-md p-4 hover:shadow cursor-pointer"
            onClick={() => navigate(`/dashboards/${d.id}`)}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <LayoutDashboard className="h-5 w-5 text-slate-500 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{d.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{d.code}</div>
                </div>
              </div>
              <div className="flex gap-1">
                {d.isSystem && <span className="text-[10px] uppercase bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">System</span>}
                {d.isShared && !d.isSystem && <span className="text-[10px] uppercase bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded">Shared</span>}
              </div>
            </div>
            {d.description && <div className="text-xs text-slate-600 mt-2 line-clamp-2">{d.description}</div>}
            <div className="flex justify-end mt-2">
              {!d.isSystem && (
                <Can permission="dashboard.write">
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(d); }}>
                    <Trash2 className="h-3 w-3 text-red-600" />
                  </Button>
                </Can>
              )}
            </div>
          </div>
        ))}
      </div>

      {dashboards.length === 0 && (
        <div className="text-sm text-slate-500 py-12 text-center border border-dashed rounded-md">
          Chưa có dashboard nào. Bấm "Tạo" để bắt đầu.
        </div>
      )}
    </div>
  );
}
