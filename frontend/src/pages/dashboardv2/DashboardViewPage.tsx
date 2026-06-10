import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Edit } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Can } from "@/components/auth/Can";
import { useDashboardDetail } from "@/hooks/useDashboardsV2";
import { WidgetRenderer } from "@/components/dashboardv2/WidgetRenderer";

export function DashboardViewPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data, isLoading, error } = useDashboardDetail(id ? Number(id) : undefined);

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error) return <Alert variant="destructive">{String(error)}</Alert>;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate("/dashboards")}>
            <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{data.name}</h1>
            {data.description && <div className="text-sm text-slate-500">{data.description}</div>}
          </div>
        </div>
        {!data.isSystem && (
          <Can permission="dashboard.write">
            <Button variant="outline" onClick={() => navigate(`/dashboards/${data.id}/edit`)}>
              <Edit className="h-4 w-4 mr-1" />{t("common.edit")}
            </Button>
          </Can>
        )}
      </div>

      <div className="grid grid-cols-12 gap-4 auto-rows-[110px]">
        {data.widgets.map((w) => (
          <div
            key={w.id}
            className="col-span-12"
            style={{ gridColumn: `span ${w.cols} / span ${w.cols}`, gridRow: `span ${w.rows} / span ${w.rows}` }}
          >
            <WidgetRenderer widget={w} />
          </div>
        ))}
      </div>

      {data.widgets.length === 0 && (
        <div className="text-sm text-slate-500 py-12 text-center border border-dashed rounded-md">
          Dashboard chưa có widget nào.
        </div>
      )}
    </div>
  );
}
