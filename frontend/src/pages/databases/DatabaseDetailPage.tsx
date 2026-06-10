import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Network, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useDatabaseDetail, useDeleteDatabase } from "@/hooks/useDatabases";
import { ServicesUsingCiSection } from "@/components/services/ServicesUsingCiSection";

export function DatabaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const numericId = Number(id);
  const { data: d, isLoading, error } = useDatabaseDetail(numericId);
  const deleteMut = useDeleteDatabase();

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error || !d) return <Alert variant="destructive">{String(error ?? "Not found")}</Alert>;

  const onDelete = async () => {
    if (!confirm(t("databases.confirm_delete", { name: d.name }))) return;
    await deleteMut.mutateAsync(d.id);
    navigate("/inventory/databases", { replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/inventory/databases")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{d.name}</h1>
          <code className="text-sm text-slate-500">{d.code}</code>
        </div>
        <div className="flex gap-2">
          <Link to={`/inventory/dependency-graph/database/${d.id}`}>
            <Button variant="outline">
              <Network className="h-4 w-4 mr-1" />
              {t("nav.dependency_graph")}
            </Button>
          </Link>
          <Link to={`/inventory/databases/${d.id}/edit`}>
            <Button variant="outline"><Pencil className="h-4 w-4 mr-1" />{t("common.edit")}</Button>
          </Link>
          <Button variant="destructive" onClick={onDelete}><Trash2 className="h-4 w-4 mr-1" />{t("common.delete")}</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Section title={t("servers.section.identity")} fields={[
          [t("databases.db_name"), d.dbName],
          [t("databases.instance_name"), d.instanceName],
          [t("servers.description"), d.description],
        ]} />
        <Section title={t("databases.section.engine")} fields={[
          [t("databases.engine"), `${d.engine} ${d.engineVersion ?? ""}`],
          [t("databases.edition"), d.edition],
          ["Host:Port", `${d.host ?? "—"}:${d.port ?? "—"}`],
          [t("databases.deployment_model"), d.deploymentModel],
        ]} />
        <Section title={t("servers.section.classification")} fields={[
          [t("servers.status"), d.status],
          [t("servers.environment"), d.environment],
          [t("servers.criticality"), d.businessCriticality],
        ]} />
        <Section title={t("databases.section.backup")} fields={[
          [t("databases.backup_schedule"), d.backupSchedule],
          ["RPO (min)", d.rpoMinutes],
          ["RTO (min)", d.rtoMinutes],
          [t("databases.retention_days"), d.retentionDays],
        ]} />
      </div>

      <ServicesUsingCiSection ciId={d.id} />

      <Card>
        <CardHeader><CardTitle>{t("servers.section.audit")}</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">
          <div>{t("servers.created_at")}: <code>{d.createdAt}</code></div>
          <div>{t("servers.updated_at")}: <code>{d.updatedAt}</code></div>
          <Link to={`/audit?entityType=ci_database&entityId=${d.id}`} className="text-slate-900 underline mt-2 inline-block">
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
