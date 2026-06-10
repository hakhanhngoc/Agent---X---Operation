import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Pencil, Trash2, AlertTriangle, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DetailSection } from "@/components/forms/DetailSection";
import { Can } from "@/components/auth/Can";
import { useToast } from "@/components/ui/Toaster";
import { useSslCertificateDetail, useDeleteSslCertificate } from "@/hooks/useSslCertificates";

export function SslCertificateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const toast = useToast();
  const numericId = Number(id);
  const { data: d, isLoading, error } = useSslCertificateDetail(numericId);
  const deleteMut = useDeleteSslCertificate();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error || !d) return <Alert variant="destructive">{String(error ?? "Not found")}</Alert>;

  const onDelete = async () => {
    if (!confirm(t("common.confirm_delete", { name: d.commonName }))) return;
    try {
      await deleteMut.mutateAsync(d.id);
      toast.success(t("common.deleted"), d.code);
      navigate("/inventory/ssl-certificates", { replace: true });
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const expiryStatus = (() => {
    if (d.daysUntilExpiry == null) return null;
    if (d.daysUntilExpiry < 0)
      return { label: t("ssl_certificates.expired_days_ago", { days: Math.abs(d.daysUntilExpiry) }), color: "bg-red-100 text-red-700", icon: <AlertTriangle className="h-4 w-4" /> };
    if (d.daysUntilExpiry <= 30)
      return { label: t("ssl_certificates.expires_in_days", { days: d.daysUntilExpiry }), color: "bg-amber-100 text-amber-800", icon: <AlertTriangle className="h-4 w-4" /> };
    if (d.daysUntilExpiry <= 60)
      return { label: t("ssl_certificates.expires_in_days", { days: d.daysUntilExpiry }), color: "bg-yellow-100 text-yellow-800", icon: <AlertTriangle className="h-4 w-4" /> };
    return { label: t("ssl_certificates.expires_in_days", { days: d.daysUntilExpiry }), color: "bg-emerald-100 text-emerald-700", icon: <ShieldCheck className="h-4 w-4" /> };
  })();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/inventory/ssl-certificates")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{d.commonName}</h1>
          <code className="text-sm text-slate-500">{d.code}</code>
        </div>
        <div className="flex gap-2">
          <Can permission="ci.write">
            <Link to={`/inventory/ssl-certificates/${d.id}/edit`}>
              <Button variant="outline"><Pencil className="h-4 w-4 mr-1" />{t("common.edit")}</Button>
            </Link>
          </Can>
          <Can permission="ci.delete">
            <Button variant="destructive" onClick={onDelete}><Trash2 className="h-4 w-4 mr-1" />{t("common.delete")}</Button>
          </Can>
        </div>
      </div>

      {expiryStatus && (
        <div className={`inline-flex items-center gap-2 px-3 py-2 rounded ${expiryStatus.color}`}>
          {expiryStatus.icon}
          <span className="font-medium">{expiryStatus.label}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DetailSection title={t("ssl_certificates.section.cert_info")} fields={[
          ["Common Name", d.commonName],
          ["SAN", d.san],
          ["SAN count", d.sanCount],
          ["Issuer", d.issuer],
          ["Serial number", d.serialNumber],
        ]} />
        <DetailSection title={t("ssl_certificates.section.validity")} fields={[
          ["Valid from", d.validFrom],
          ["Valid to", d.validTo],
          ["Auto-renew", d.autoRenew ? t("common.yes") : t("common.no")],
          ["Renewal provider", d.renewalProvider],
        ]} />
        <DetailSection title="Crypto" fields={[
          ["Key algorithm", d.keyAlgorithm],
          ["Key size", d.keySize],
          ["Signature algorithm", d.signatureAlgorithm],
          ["Fingerprint SHA-256", d.fingerprintSha256],
        ]} />
        <DetailSection title={t("common.section.classification")} fields={[
          [t("common.field.status"), d.status],
          [t("common.field.environment"), d.environment],
          [t("common.field.criticality"), d.businessCriticality],
          ["Cert chain URL", d.certChainUrl],
          ["Tags", d.tags?.join(", ") ?? "—"],
        ]} />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Audit</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">
          <div>{t("common.created_at")}: <code>{d.createdAt}</code></div>
          <div>{t("common.updated_at")}: <code>{d.updatedAt}</code></div>
          <Link to={`/audit?entityType=ci_ssl_certificate&entityId=${d.id}`} className="text-slate-900 underline mt-2 inline-block">
            {t("common.view_history")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
