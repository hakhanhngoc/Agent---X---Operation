import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DetailSection } from "@/components/forms/DetailSection";
import { Can } from "@/components/auth/Can";
import { useToast } from "@/components/ui/Toaster";
import { useStorageDetail, useDeleteStorage } from "@/hooks/useStorage";

export function StorageDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const toast = useToast();
  const numericId = Number(id);
  const { data: d, isLoading, error } = useStorageDetail(numericId);
  const deleteMut = useDeleteStorage();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error || !d) return <Alert variant="destructive">{String(error ?? "Not found")}</Alert>;

  const usagePct = d.usedTb != null && d.capacityTb != null && d.capacityTb > 0
    ? Math.round((d.usedTb / d.capacityTb) * 100)
    : null;

  const onDelete = async () => {
    if (!confirm(t("common.confirm_delete", { name: d.name }))) return;
    try {
      await deleteMut.mutateAsync(d.id);
      toast.success(t("common.deleted"), d.code);
      navigate("/inventory/storage", { replace: true });
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/inventory/storage")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{d.name}</h1>
          <code className="text-sm text-slate-500">{d.code}</code>
        </div>
        <div className="flex gap-2">
          <Can permission="ci.write">
            <Link to={`/inventory/storage/${d.id}/edit`}>
              <Button variant="outline"><Pencil className="h-4 w-4 mr-1" />{t("common.edit")}</Button>
            </Link>
          </Can>
          <Can permission="ci.delete">
            <Button variant="destructive" onClick={onDelete}><Trash2 className="h-4 w-4 mr-1" />{t("common.delete")}</Button>
          </Can>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DetailSection title={t("storage.section.info")} fields={[
          [t("common.field.type"), d.storageType],
          ["Vendor", d.vendor],
          ["Model", d.model],
          ["Serial", d.serialNumber],
          ["Protocol", d.protocol],
          ["RAID", d.raidLevel],
        ]} />
        <Card>
          <CardHeader><CardTitle className="text-base">{t("storage.section.capacity_perf")}</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-2">
            <div className="flex justify-between"><span className="text-slate-500">Capacity</span><span>{d.capacityTb ?? "—"} TB</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Used</span><span>{d.usedTb ?? "—"} TB</span></div>
            {usagePct != null && (
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-500">{t("storage.usage")}</span>
                  <span className="tabular-nums">{usagePct}%</span>
                </div>
                <div className="h-2 bg-slate-200 rounded">
                  <div
                    className={`h-full rounded ${usagePct > 90 ? "bg-red-500" : usagePct > 75 ? "bg-amber-500" : "bg-emerald-500"}`}
                    style={{ width: `${usagePct}%` }}
                  />
                </div>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-100 pt-1.5"><span className="text-slate-500">IOPS max</span><span>{d.iopsMax ?? "—"}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Throughput</span><span>{d.throughputMbps ?? "—"} MB/s</span></div>
          </CardContent>
        </Card>
        <DetailSection title={t("storage.section.management")} fields={[
          ["Mgmt URL", d.mgmtUrl],
          ["Location", d.location],
          ["Install date", d.installDate],
        ]} />
        <DetailSection title={t("common.section.classification")} fields={[
          [t("common.field.status"), d.status],
          [t("common.field.environment"), d.environment],
          [t("common.field.criticality"), d.businessCriticality],
          ["Tags", d.tags?.join(", ") ?? "—"],
        ]} />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Audit</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">
          <div>{t("common.created_at")}: <code>{d.createdAt}</code></div>
          <div>{t("common.updated_at")}: <code>{d.updatedAt}</code></div>
          <Link to={`/audit?entityType=ci_storage&entityId=${d.id}`} className="text-slate-900 underline mt-2 inline-block">
            {t("common.view_history")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
