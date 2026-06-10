import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { DetailSection } from "@/components/forms/DetailSection";
import { Can } from "@/components/auth/Can";
import { useToast } from "@/components/ui/Toaster";
import { useNetworkDeviceDetail, useDeleteNetworkDevice } from "@/hooks/useNetworkDevices";

export function NetworkDeviceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const toast = useToast();
  const numericId = Number(id);
  const { data: d, isLoading, error } = useNetworkDeviceDetail(numericId);
  const deleteMut = useDeleteNetworkDevice();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error || !d) return <Alert variant="destructive">{String(error ?? "Not found")}</Alert>;

  const onDelete = async () => {
    if (!confirm(t("common.confirm_delete", { name: d.name }))) return;
    try {
      await deleteMut.mutateAsync(d.id);
      toast.success(t("common.deleted"), d.code);
      navigate("/inventory/network-devices", { replace: true });
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/inventory/network-devices")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{d.name}</h1>
          <code className="text-sm text-slate-500">{d.code}</code>
        </div>
        <div className="flex gap-2">
          <Can permission="ci.write">
            <Link to={`/inventory/network-devices/${d.id}/edit`}>
              <Button variant="outline"><Pencil className="h-4 w-4 mr-1" />{t("common.edit")}</Button>
            </Link>
          </Can>
          <Can permission="ci.delete">
            <Button variant="destructive" onClick={onDelete}><Trash2 className="h-4 w-4 mr-1" />{t("common.delete")}</Button>
          </Can>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DetailSection title={t("common.section.identity")} fields={[
          [t("network_devices.device_type"), d.deviceType],
          ["Vendor", d.vendor],
          ["Model", d.model],
          ["Serial", d.serialNumber],
          [t("common.field.description"), d.description],
        ]} />
        <DetailSection title={t("network_devices.section.device_info")} fields={[
          ["Mgmt IP", d.mgmtIp],
          ["Mgmt VLAN", d.mgmtVlan],
          [t("network_devices.port_count"), d.portCount],
          ["Firmware", d.firmwareVersion],
          ["License tier", d.licenseTier],
          ["Power (W)", d.powerWatts],
        ]} />
        <DetailSection title={t("common.field.location")} fields={[
          ["Location", d.location],
          ["Rack", d.rack],
          ["U position", d.rackUnit],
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
          <Link to={`/audit?entityType=ci_network_device&entityId=${d.id}`} className="text-slate-900 underline mt-2 inline-block">
            {t("common.view_history")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
