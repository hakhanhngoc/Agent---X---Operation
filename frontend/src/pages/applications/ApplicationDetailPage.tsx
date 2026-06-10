import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Network, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useApplicationDetail, useDeleteApplication } from "@/hooks/useApplications";
import { ServicesUsingCiSection } from "@/components/services/ServicesUsingCiSection";

export function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const numericId = Number(id);
  const { data: a, isLoading, error } = useApplicationDetail(numericId);
  const deleteMut = useDeleteApplication();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error || !a) return <Alert variant="destructive">{String(error ?? "Not found")}</Alert>;

  const onDelete = async () => {
    if (!confirm(t("applications.confirm_delete", { name: a.name }))) return;
    await deleteMut.mutateAsync(a.id);
    navigate("/inventory/applications", { replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/inventory/applications")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{a.name}</h1>
          <code className="text-sm text-slate-500">{a.code}</code>
        </div>
        <div className="flex gap-2">
          <Link to={`/inventory/dependency-graph/application/${a.id}`}>
            <Button variant="outline">
              <Network className="h-4 w-4 mr-1" />
              {t("nav.dependency_graph")}
            </Button>
          </Link>
          <Link to={`/inventory/applications/${a.id}/edit`}>
            <Button variant="outline"><Pencil className="h-4 w-4 mr-1" />{t("common.edit")}</Button>
          </Link>
          <Button variant="destructive" onClick={onDelete}><Trash2 className="h-4 w-4 mr-1" />{t("common.delete")}</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Section title={t("servers.section.identity")} fields={[
          [t("applications.app_name"), a.appName],
          [t("applications.version"), a.version],
          [t("servers.description"), a.description],
        ]} />
        <Section title={t("applications.section.tech")} fields={[
          [t("applications.app_type"), a.appType],
          ["URL", a.url],
          [t("applications.tech_stack"), a.techStack],
          [t("applications.framework"), a.framework],
        ]} />
        <Section title={t("servers.section.classification")} fields={[
          [t("servers.status"), a.status],
          [t("servers.environment"), a.environment],
          [t("servers.criticality"), a.businessCriticality],
        ]} />
        <Section title={t("applications.section.license")} fields={[
          [t("applications.license_type"), a.licenseType],
          [t("applications.license_count"), a.licenseCount],
          [t("applications.license_expiry"), a.licenseExpiryDate],
          [t("applications.user_count"), a.userCount],
          [t("applications.department"), a.department],
        ]} />
        <Section title={t("applications.deployment.title")} fields={[
          [t("applications.deployment.host_label"), a.host],
          [t("applications.deployment.port_label"), a.port],
          [t("applications.deployment.container_name_label"), a.containerName],
          [t("applications.deployment.install_path_label"), a.installPath],
        ]} />
      </div>

      <ServicesUsingCiSection ciId={a.id} />

      <Card>
        <CardHeader><CardTitle>{t("servers.section.audit")}</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">
          <div>{t("servers.created_at")}: <code>{a.createdAt}</code></div>
          <div>{t("servers.updated_at")}: <code>{a.updatedAt}</code></div>
          <Link to={`/audit?entityType=ci_application&entityId=${a.id}`} className="text-slate-900 underline mt-2 inline-block">
            {t("servers.view_history")}
          </Link>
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
              <dd className="text-slate-900 text-right max-w-[60%] truncate">{value == null || value === "" ? "—" : String(value)}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
