import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { X, Loader2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useApplicationDetail } from "@/hooks/useApplications";
import { useDatabaseDetail } from "@/hooks/useDatabases";
import type { DiscoveryMatch } from "@/types/inventory";

interface Props {
  match: DiscoveryMatch;
  onClose: () => void;
}

export function CmdbCiPreviewModal({ match, onClose }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const isApp = match.ciType === "APPLICATION";
  const appQuery = useApplicationDetail(isApp ? match.ciId ?? undefined : undefined);
  const dbQuery = useDatabaseDetail(!isApp ? match.ciId ?? undefined : undefined);
  const loading = isApp ? appQuery.isLoading : dbQuery.isLoading;
  const error = isApp ? appQuery.error : dbQuery.error;
  const app = appQuery.data;
  const db = dbQuery.data;

  const openFull = () => {
    if (match.viewUrl) {
      onClose();
      navigate(match.viewUrl);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-lg shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">
              {match.name ?? t("inventory_discovery.view_detail")}
            </h2>
            <p className="text-xs font-mono text-slate-500 truncate">{match.code}</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 shrink-0 ml-3">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading && (
            <div className="flex items-center justify-center py-10 text-slate-500">
              <Loader2 className="h-5 w-5 mr-2 animate-spin" />
              {t("common.loading")}
            </div>
          )}
          {error != null && <Alert variant="destructive">{String(error)}</Alert>}
          {!loading && !error && isApp && app && <ApplicationFields a={app} t={t} />}
          {!loading && !error && !isApp && db && <DatabaseFields d={db} t={t} />}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          {match.viewUrl && (
            <Button onClick={openFull}>
              <ExternalLink className="h-4 w-4 mr-1" />
              {t("inventory_discovery.open_full")}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {t("common.close")}
          </Button>
        </div>
      </div>
    </div>
  );
}

type TFn = (key: string, opts?: Record<string, unknown>) => string;

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between border-b border-slate-100 py-1.5 last:border-0 gap-3">
      <dt className="text-slate-500 text-sm shrink-0">{label}</dt>
      <dd className="text-slate-900 text-sm text-right break-all">{value == null || value === "" ? "—" : value}</dd>
    </div>
  );
}

function ApplicationFields({ a, t }: { a: import("@/types/inventory").CiApplication; t: TFn }) {
  return (
    <dl className="space-y-0">
      <Row label={t("applications.app_name")} value={a.appName} />
      <Row label={t("applications.app_type")} value={a.appType} />
      <Row label={t("applications.version")} value={a.version} />
      <Row label={t("servers.status")} value={a.status} />
      <Row label={t("servers.environment")} value={a.environment} />
      <Row label={t("servers.criticality")} value={a.businessCriticality} />
      <Row label={t("applications.deployment.host_label")} value={a.host} />
      <Row label={t("applications.deployment.port_label")} value={a.port} />
      <Row label={t("applications.deployment.container_name_label")} value={a.containerName} />
      <Row label={t("applications.deployment.install_path_label")} value={a.installPath} />
      <Row label={t("servers.description")} value={a.description} />
    </dl>
  );
}

function DatabaseFields({ d, t }: { d: import("@/types/inventory").CiDatabase; t: TFn }) {
  return (
    <dl className="space-y-0">
      <Row label={t("databases.db_name")} value={d.dbName} />
      <Row label={t("databases.engine")} value={`${d.engine}${d.engineVersion ? ` ${d.engineVersion}` : ""}`} />
      <Row label={t("databases.host")} value={d.host} />
      <Row label={t("databases.port")} value={d.port} />
      <Row label={t("servers.status")} value={d.status} />
      <Row label={t("servers.environment")} value={d.environment} />
      <Row label={t("servers.criticality")} value={d.businessCriticality} />
      <Row label={t("servers.description")} value={d.description} />
    </dl>
  );
}
