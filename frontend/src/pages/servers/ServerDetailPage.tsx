import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Network, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Can } from "@/components/auth/Can";
import { useToast } from "@/components/ui/Toaster";
import { useDeleteServer, useServerDetail } from "@/hooks/useServers";
import type { CiServer } from "@/types/inventory";
import { LifecycleSection } from "@/components/lifecycle/LifecycleSection";
import { HealthSection } from "@/components/monitoring/HealthSection";
import { ServerHealthCheckSection } from "@/components/agents/ServerHealthCheckSection";
import { TicketsSection } from "@/components/itsm/TicketsSection";
import { ServicesUsingCiSection } from "@/components/services/ServicesUsingCiSection";
import type { CiStatusCode } from "@/types/lifecycle";

export function ServerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const toast = useToast();
  const numericId = Number(id);
  const { data: server, isLoading, error } = useServerDetail(numericId);
  const deleteMut = useDeleteServer();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error || !server) return <Alert variant="destructive">{String(error ?? "Not found")}</Alert>;

  const onDelete = async () => {
    if (!confirm(t("servers.confirm_delete", { name: server.name }))) return;
    try {
      await deleteMut.mutateAsync(server.id);
      toast.success(t("common.deleted"), server.code);
      navigate("/inventory/servers", { replace: true });
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/inventory/servers")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{server.name}</h1>
          <code className="text-sm text-slate-500">{server.code}</code>
        </div>
        <div className="flex gap-2">
          <Link to={`/inventory/dependency-graph/server/${server.id}`}>
            <Button variant="outline">
              <Network className="h-4 w-4 mr-1" />
              {t("nav.dependency_graph")}
            </Button>
          </Link>
          <Can permission="ci.write">
            <Link to={`/inventory/servers/${server.id}/edit`}>
              <Button variant="outline">
                <Pencil className="h-4 w-4 mr-1" />
                {t("common.edit")}
              </Button>
            </Link>
          </Can>
          <Can permission="ci.delete">
            <Button variant="destructive" onClick={onDelete}>
              <Trash2 className="h-4 w-4 mr-1" />
              {t("common.delete")}
            </Button>
          </Can>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Section title={t("servers.section.identity")} fields={[
          [t("servers.code"), server.code],
          [t("servers.hostname"), server.hostname],
          ["FQDN", server.fqdn],
          [t("servers.description"), server.description],
        ]} />

        <Section title={t("servers.section.classification")} fields={[
          [t("servers.status"), server.status],
          [t("servers.environment"), server.environment],
          [t("servers.criticality"), server.businessCriticality],
          [t("servers.server_type"), server.serverType],
        ]} />

        <Section title={t("servers.section.network")} fields={[
          ["IP Private", server.ipPrivate],
          ["IP Public", server.ipPublic],
          ["MAC", server.macAddress],
        ]} />

        <Section title={t("servers.section.hardware")} fields={[
          [t("servers.manufacturer"), server.manufacturer],
          [t("servers.model"), server.model],
          [t("servers.serial"), server.serialNumber],
          ["CPU", `${server.cpuCores ?? "—"} cores · ${server.cpuModel ?? ""}`],
          ["RAM", server.ramGb ? `${server.ramGb} GB` : "—"],
          ["Disk", server.diskTotalGb ? `${server.diskTotalGb} GB ${server.diskType ?? ""}` : "—"],
        ]} />

        <Section title={t("servers.section.software")} fields={[
          ["OS", `${server.osName ?? "—"} ${server.osVersion ?? ""}`],
          ["Kernel", server.kernelVersion],
          [t("servers.patch_level"), server.patchLevel],
          ["Hypervisor", server.hypervisor],
        ]} />

        <Section title={t("servers.section.location")} fields={[
          ["Datacenter", server.datacenter],
          ["Rack", server.rack],
          ["Rack Unit", server.rackUnit],
          [t("servers.install_date"), server.installDate],
        ]} />
      </div>

      <HealthSection ciId={server.id} />

      <ServerHealthCheckSection serverId={server.id} configured={server.healthCheckConfigured} />

      <TicketsSection ciId={server.id} ciCode={server.code} ciName={server.name} />

      <ServicesUsingCiSection ciId={server.id} />

      <LifecycleSection ciId={server.id} currentStatus={server.status as CiStatusCode} />

      <Card>
        <CardHeader><CardTitle>{t("servers.section.audit")}</CardTitle></CardHeader>
        <CardContent>
          <div className="text-sm text-slate-600 space-y-1">
            <div>{t("servers.created_at")}: <code>{server.createdAt}</code></div>
            <div>{t("servers.updated_at")}: <code>{server.updatedAt}</code></div>
            <Link
              to={`/audit?entityType=ci_server&entityId=${server.id}`}
              className="text-slate-900 underline mt-2 inline-block"
            >
              {t("servers.view_history")}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Section({ title, fields }: { title: string; fields: [string, unknown][] }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        <dl className="text-sm space-y-1">
          {fields.map(([label, value]) => (
            <div key={label} className="flex justify-between border-b border-slate-100 py-1.5 last:border-0">
              <dt className="text-slate-500">{label}</dt>
              <dd className="text-slate-900 text-right max-w-[60%] truncate">{format(value)}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function format(v: unknown): string {
  if (v == null || v === "") return "—";
  return String(v);
}

// Keep CiServer import alive for type safety (avoid unused warning)
export type _ServerType = CiServer;
