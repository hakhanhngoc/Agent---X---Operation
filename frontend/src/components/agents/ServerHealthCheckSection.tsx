import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Activity, AlertCircle, ExternalLink, Play, RefreshCw, Settings } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { HealthReportView } from "@/components/agents/HealthReportView";
import { serverApi } from "@/lib/api/inventory";
import type { ServerHealthReport } from "@/types/serverAgent";

interface Props {
  serverId: number;
  configured: boolean;  // CMDB đã có ssh_username + auth method + key/password chưa?
}

export function ServerHealthCheckSection({ serverId, configured }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [report, setReport] = useState<ServerHealthReport | null>(null);
  const [running, setRunning] = useState(false);

  const onRun = async () => {
    setRunning(true);
    try {
      const res = await serverApi.runHealthCheck(serverId);
      setReport(res.report);
      toast.success(
        t("servers.health_check.done"),
        `${res.report.overall_status} · ${res.report.health_score}/100`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(t("servers.health_check.failed"), msg);
    } finally {
      setRunning(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4" /> {t("servers.health_check.title")}
          </CardTitle>
          <div className="flex gap-2">
            <Link to="/agents/server">
              <Button variant="ghost" size="sm">
                <ExternalLink className="h-3.5 w-3.5 mr-1" />
                {t("servers.health_check.open_agent_page")}
              </Button>
            </Link>
            <Can permission="server.health_check.run">
              <Button onClick={onRun} disabled={!configured || running} size="sm">
                {running ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />
                    {t("servers.health_check.running")}
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 mr-1" />
                    {t("servers.health_check.run_now")}
                  </>
                )}
              </Button>
            </Can>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {!configured && (
          <Alert variant="warning">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="text-xs">
                <div className="font-medium">{t("servers.health_check.not_configured_title")}</div>
                <div className="mt-1">{t("servers.health_check.not_configured_hint")}</div>
                <div className="mt-2">
                  <Can permission="ci.write">
                    <Link
                      to={`/inventory/servers/${serverId}/edit`}
                      className="inline-flex items-center gap-1 text-amber-900 underline"
                    >
                      <Settings className="h-3 w-3" />
                      {t("servers.health_check.configure_now")}
                    </Link>
                  </Can>
                </div>
              </div>
            </div>
          </Alert>
        )}

        {configured && !report && !running && (
          <div className="text-sm text-slate-500 py-4 text-center">
            {t("servers.health_check.idle_hint")}
          </div>
        )}

        {report && (
          <div className="mt-2">
            <HealthReportView report={report} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
