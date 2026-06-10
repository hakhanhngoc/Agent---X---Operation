import { useNavigate, useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Edit, ArrowLeft, Trash2, ExternalLink, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { DetailSection } from "@/components/forms/DetailSection";
import { useContractDetail, useDeleteContract } from "@/hooks/useContracts";

export function ContractDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: c, isLoading, error } = useContractDetail(id ? Number(id) : undefined);
  const deleteMut = useDeleteContract();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error) return <Alert variant="destructive">{String(error)}</Alert>;
  if (!c) return null;

  const days = c.daysUntilExpiry;
  const expiringClass =
    days < 0   ? "bg-red-100 text-red-800"
  : days <= 30 ? "bg-amber-100 text-amber-800"
  : days <= 90 ? "bg-yellow-100 text-yellow-800"
               : "bg-emerald-100 text-emerald-800";

  const onDelete = async () => {
    if (!confirm(t("common.confirm_delete", { name: c.title }))) return;
    try {
      await deleteMut.mutateAsync(c.id);
      toast.success(t("common.deleted"));
      navigate("/contracts");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate("/contracts")}>
            <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{c.title}</h1>
          <span className="text-sm text-slate-500 font-mono">{c.code}</span>
        </div>
        <div className="flex gap-2">
          <Can permission="contract.write">
            <Button variant="outline" onClick={() => navigate(`/contracts/${c.id}/edit`)}>
              <Edit className="h-4 w-4 mr-1" />{t("common.edit")}
            </Button>
          </Can>
          <Can permission="contract.delete">
            <Button variant="outline" onClick={onDelete}>
              <Trash2 className="h-4 w-4 mr-1 text-red-600" />{t("common.delete")}
            </Button>
          </Can>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700">{c.contractType}</span>
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-100 text-blue-800">{c.status}</span>
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${expiringClass}`}>
          {days < 0 && <AlertTriangle className="h-3 w-3" />}
          {days < 0 ? t("contracts.expired_long", { days: Math.abs(days) }) : t("contracts.expires_in_short", { days })}
        </span>
      </div>

      <DetailSection title={t("contracts.section_general")} fields={[
        ["Vendor", c.vendor],
        ["Vendor contact", c.vendorContact],
        ["Contract no", c.contractNo],
        [t("contracts.start_date"), c.startDate],
        [t("contracts.end_date"), c.endDate],
        ["Auto renew", c.autoRenew ? t("common.yes") : t("common.no")],
        ["Notice (days)", c.renewalNoticeDays],
        [t("contracts.value"), c.value != null ? `${c.value} ${c.currency}` : null],
        ["Payment terms", c.paymentTerms],
      ]} />

      {c.attachmentUrl && (
        <div className="text-sm">
          <a href={c.attachmentUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
            <ExternalLink className="h-3 w-3" /> {t("contracts.attachment_link")}
          </a>
        </div>
      )}

      {c.notes && (
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <h3 className="text-sm font-semibold mb-1">Notes</h3>
          <div className="text-sm whitespace-pre-line text-slate-700">{c.notes}</div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-md p-4">
        <h3 className="text-sm font-semibold mb-2">{t("contracts.linked_cis_title")} ({c.linkedCis.length})</h3>
        {c.linkedCis.length === 0 ? (
          <div className="text-xs text-slate-400">{t("contracts.no_linked_ci")}</div>
        ) : (
          <ul className="space-y-1 text-sm">
            {c.linkedCis.map(ci => (
              <li key={ci.id} className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-500">{ci.code}</span>
                <Link
                  to={`/inventory/${routeForType(ci.resourceType)}/${ci.id}`}
                  className="text-blue-600 hover:underline"
                >
                  {ci.name}
                </Link>
                <span className="text-xs text-slate-500">({ci.resourceType})</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function routeForType(rt: string): string {
  switch (rt) {
    case "SERVER": return "servers";
    case "DATABASE": return "databases";
    case "APPLICATION": return "applications";
    case "NETWORK_DEVICE": return "network-devices";
    case "STORAGE": return "storage";
    case "CLOUD_RESOURCE": return "cloud-resources";
    case "SOFTWARE_LICENSE": return "software-licenses";
    case "SSL_CERTIFICATE": return "ssl-certificates";
    default: return "servers";
  }
}
