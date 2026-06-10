import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Pencil, Trash2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DetailSection } from "@/components/forms/DetailSection";
import { Can } from "@/components/auth/Can";
import { useToast } from "@/components/ui/Toaster";
import { useSoftwareLicenseDetail, useDeleteSoftwareLicense } from "@/hooks/useSoftwareLicenses";

export function SoftwareLicenseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const toast = useToast();
  const numericId = Number(id);
  const { data: d, isLoading, error } = useSoftwareLicenseDetail(numericId);
  const deleteMut = useDeleteSoftwareLicense();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error || !d) return <Alert variant="destructive">{String(error ?? "Not found")}</Alert>;

  const onDelete = async () => {
    if (!confirm(t("common.confirm_delete", { name: d.product }))) return;
    try {
      await deleteMut.mutateAsync(d.id);
      toast.success(t("common.deleted"), d.code);
      navigate("/inventory/software-licenses", { replace: true });
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const seatsPct = (d.seatsTotal != null && d.seatsTotal > 0 && d.seatsUsed != null)
    ? Math.round((d.seatsUsed / d.seatsTotal) * 100)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/inventory/software-licenses")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{d.product}</h1>
          <code className="text-sm text-slate-500">{d.code}</code>
        </div>
        <div className="flex gap-2">
          <Can permission="ci.write">
            <Link to={`/inventory/software-licenses/${d.id}/edit`}>
              <Button variant="outline"><Pencil className="h-4 w-4 mr-1" />{t("common.edit")}</Button>
            </Link>
          </Can>
          <Can permission="ci.delete">
            <Button variant="destructive" onClick={onDelete}><Trash2 className="h-4 w-4 mr-1" />{t("common.delete")}</Button>
          </Can>
        </div>
      </div>

      {d.daysUntilExpiry != null && d.daysUntilExpiry < 60 && (
        <div className={`inline-flex items-center gap-2 px-3 py-2 rounded ${d.daysUntilExpiry < 0 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
          <AlertTriangle className="h-4 w-4" />
          <span className="font-medium">
            {d.daysUntilExpiry < 0
              ? t("software_licenses.expired_days_ago", { days: Math.abs(d.daysUntilExpiry) })
              : t("software_licenses.expires_in_days", { days: d.daysUntilExpiry })}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DetailSection title={t("software_licenses.section.info")} fields={[
          [t("common.field.product"), d.product],
          [t("common.field.type"), d.licenseType],
          ["Publisher", d.publisher],
          ["Contract number", d.contractNumber],
          ["Support contact", d.supportContact],
        ]} />
        <Card>
          <CardHeader><CardTitle className="text-base">Seats</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-2">
            <div className="flex justify-between"><span className="text-slate-500">Total</span><span>{d.seatsTotal ?? "—"}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Used</span><span>{d.seatsUsed ?? "—"}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Available</span><span>{d.seatsAvailable ?? "—"}</span></div>
            {seatsPct != null && (
              <div>
                <div className="flex justify-between mb-1"><span className="text-slate-500">{t("software_licenses.usage_label")}</span><span className="tabular-nums">{seatsPct}%</span></div>
                <div className="h-2 bg-slate-200 rounded">
                  <div
                    className={`h-full rounded ${seatsPct > 95 ? "bg-red-500" : seatsPct > 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                    style={{ width: `${seatsPct}%` }}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        <DetailSection title={t("ssl_certificates.section.validity")} fields={[
          ["Purchase date", d.purchaseDate],
          ["Activation date", d.activationDate],
          ["Expiry date", d.expiryDate],
          ["Renewal date", d.renewalDate],
        ]} />
        <DetailSection title={t("software_licenses.section.cost_classification")} fields={[
          ["Cost total", d.costTotal == null ? "—" : `${d.costTotal} ${d.costCurrency ?? ""}`],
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
          <Link to={`/audit?entityType=ci_software_license&entityId=${d.id}`} className="text-slate-900 underline mt-2 inline-block">
            {t("common.view_history")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
