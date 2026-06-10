import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Save, Activity } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import {
  useCreateMonitoringSource,
  useMonitoringSource,
  useTestMonitoringSource,
  useUpdateMonitoringSource,
} from "@/hooks/useMonitoring";
import type { MonitoringSourceRequest, MonitoringSourceType } from "@/types/monitoring";

const TYPES = ["ZABBIX", "PROMETHEUS"] as const;

export function MonitoringSourceFormPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const isEdit = id != null;
  const navigate = useNavigate();
  const toast = useToast();
  const { data: existing } = useMonitoringSource(isEdit ? Number(id) : undefined);
  const createMut = useCreateMonitoringSource();
  const updateMut = useUpdateMonitoringSource();
  const testMut = useTestMonitoringSource();

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<MonitoringSourceType>("ZABBIX");
  const [baseUrl, setBaseUrl] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pollInterval, setPollInterval] = useState(60);
  const [timeoutMs, setTimeoutMs] = useState(5000);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    if (existing) {
      setCode(existing.code);
      setName(existing.name);
      setType(existing.type);
      setBaseUrl(existing.baseUrl);
      setAuthToken("");  // never load secret
      setUsername(existing.username ?? "");
      setPassword("");
      setPollInterval(existing.pollIntervalSeconds);
      setTimeoutMs(existing.timeoutMs);
      setEnabled(existing.enabled);
    }
  }, [existing]);

  async function onSave() {
    const req: MonitoringSourceRequest = {
      code, name, type, baseUrl,
      authToken: authToken || undefined,
      username: username || undefined,
      password: password || undefined,
      timeoutMs, pollIntervalSeconds: pollInterval, enabled,
    };
    try {
      if (isEdit) {
        await updateMut.mutateAsync({ id: Number(id), req });
        toast.success(t("common.updated"));
      } else {
        await createMut.mutateAsync(req);
        toast.success(t("common.created"));
      }
      navigate("/settings/monitoring");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  async function onTest() {
    if (!isEdit) {
      toast.warning(t("monitoring.save_first"));
      return;
    }
    try {
      await testMut.mutateAsync(Number(id));
      toast.success(t("monitoring.tested"));
    } catch (err) {
      toast.error(t("monitoring.test_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("monitoring.edit_source") : t("monitoring.new_source")}
        </h1>
        <Button variant="outline" onClick={() => navigate("/settings/monitoring")}>
          <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
        </Button>
      </div>

      <div className="space-y-3 bg-white border border-slate-200 rounded-md p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Code" required>
            <Input value={code} onChange={(e) => setCode(e.target.value)} disabled={isEdit} />
          </Field>
          <Field label={t("common.field.name")} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("common.field.type")} required>
            <SelectInput value={type} onChange={(e) => setType(e.target.value as MonitoringSourceType)} options={TYPES as unknown as readonly string[]} />
          </Field>
          <Field label="Base URL" required>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)}
                   placeholder={type === "ZABBIX" ? "http://zabbix.local/" : "http://prom.local:9090/"} />
          </Field>
          <Field label={`Auth token ${existing?.hasAuthToken ? t("monitoring.has_secret_hint") : ""}`} className="col-span-2">
            <Input type="password" value={authToken} onChange={(e) => setAuthToken(e.target.value)}
                   placeholder={type === "ZABBIX" ? "Zabbix API token (Bearer)" : "Prometheus bearer token"} />
          </Field>
          {type === "PROMETHEUS" && (
            <>
              <Field label="Username (basic auth)">
                <Input value={username} onChange={(e) => setUsername(e.target.value)} />
              </Field>
              <Field label={`Password ${existing?.hasPassword ? t("monitoring.has_secret_short") : ""}`}>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
            </>
          )}
          <Field label={t("monitoring.poll_interval_label")}>
            <Input type="number" value={pollInterval}
                   onChange={(e) => setPollInterval(Number(e.target.value))} min={10} max={3600} />
          </Field>
          <Field label="Timeout (ms)">
            <Input type="number" value={timeoutMs}
                   onChange={(e) => setTimeoutMs(Number(e.target.value))} min={500} max={60000} />
          </Field>
          <Field label="Enabled" className="col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              {t("monitoring.enabled_help")}
            </label>
          </Field>
        </div>

        {existing?.lastPollStatus === "FAILED" && existing.lastPollError && (
          <Alert variant="destructive">Last poll error: {existing.lastPollError}</Alert>
        )}

        <div className="flex justify-end gap-2">
          {isEdit && (
            <Button variant="outline" onClick={onTest}>
              <Activity className="h-4 w-4 mr-1" />
              {t("monitoring.test_btn")}
            </Button>
          )}
          <Button variant="outline" onClick={() => navigate("/settings/monitoring")}>
            {t("common.cancel")}
          </Button>
          <Button onClick={onSave}>
            <Save className="h-4 w-4 mr-1" />{t("common.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
