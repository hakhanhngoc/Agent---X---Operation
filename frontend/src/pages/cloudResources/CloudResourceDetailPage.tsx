import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DetailSection } from "@/components/forms/DetailSection";
import { Can } from "@/components/auth/Can";
import { useToast } from "@/components/ui/Toaster";
import { useCloudResourceDetail, useDeleteCloudResource } from "@/hooks/useCloudResources";

export function CloudResourceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const toast = useToast();
  const numericId = Number(id);
  const { data: d, isLoading, error } = useCloudResourceDetail(numericId);
  const deleteMut = useDeleteCloudResource();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error || !d) return <Alert variant="destructive">{String(error ?? "Not found")}</Alert>;

  const onDelete = async () => {
    if (!confirm(t("common.confirm_delete", { name: d.name }))) return;
    try {
      await deleteMut.mutateAsync(d.id);
      toast.success(t("common.deleted"), d.code);
      navigate("/inventory/cloud-resources", { replace: true });
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/inventory/cloud-resources")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{d.name}</h1>
          <code className="text-sm text-slate-500">{d.code}</code>
        </div>
        <div className="flex gap-2">
          <Can permission="ci.write">
            <Link to={`/inventory/cloud-resources/${d.id}/edit`}>
              <Button variant="outline"><Pencil className="h-4 w-4 mr-1" />{t("common.edit")}</Button>
            </Link>
          </Can>
          <Can permission="ci.delete">
            <Button variant="destructive" onClick={onDelete}><Trash2 className="h-4 w-4 mr-1" />{t("common.delete")}</Button>
          </Can>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DetailSection title={t("cloud_resources.section.info")} fields={[
          ["Provider", d.provider],
          [t("cloud_resources.resource_kind"), d.resourceKind],
          ["Region", d.region],
          ["Account ID", d.accountId],
          ["Resource ID", d.resourceId],
        ]} />
        <DetailSection title={t("cloud_resources.section.config")} fields={[
          ["Instance type", d.instanceType],
          ["State", d.state],
          ["Cost/month", d.costMonthly == null ? "—" : `${d.costMonthly} ${d.costCurrency ?? ""}`],
          ["Last synced", d.lastSyncedAt],
        ]} />
        <DetailSection title={t("common.section.classification")} fields={[
          [t("common.field.status"), d.status],
          [t("common.field.environment"), d.environment],
          [t("common.field.criticality"), d.businessCriticality],
          ["Vendor", d.vendor],
          ["Tags", d.tags?.join(", ") ?? "—"],
        ]} />
        {d.tagsJson && Object.keys(d.tagsJson).length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-base">Cloud tags (raw)</CardTitle></CardHeader>
            <CardContent>
              <pre className="text-xs bg-slate-50 p-2 rounded overflow-x-auto">
                {JSON.stringify(d.tagsJson, null, 2)}
              </pre>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Audit</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">
          <div>{t("common.created_at")}: <code>{d.createdAt}</code></div>
          <div>{t("common.updated_at")}: <code>{d.updatedAt}</code></div>
          <Link to={`/audit?entityType=ci_cloud_resource&entityId=${d.id}`} className="text-slate-900 underline mt-2 inline-block">
            {t("common.view_history")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
