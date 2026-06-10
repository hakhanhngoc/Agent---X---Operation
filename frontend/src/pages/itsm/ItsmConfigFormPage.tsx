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
  useCreateItsmConfig,
  useItsmConfig,
  useTestItsmConfig,
  useUpdateItsmConfig,
} from "@/hooks/useItsm";
import type { ItsmConfigRequest, ItsmSystem } from "@/types/itsm";

const SYSTEMS = ["JIRA", "SERVICENOW"] as const;

export function ItsmConfigFormPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const isEdit = id != null;
  const navigate = useNavigate();
  const toast = useToast();
  const { data: existing } = useItsmConfig(isEdit ? Number(id) : undefined);
  const createMut = useCreateItsmConfig();
  const updateMut = useUpdateItsmConfig();
  const testMut = useTestItsmConfig();

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [system, setSystem] = useState<ItsmSystem>("JIRA");
  const [baseUrl, setBaseUrl] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [projectKey, setProjectKey] = useState("");
  const [issueType, setIssueType] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    if (existing) {
      setCode(existing.code);
      setName(existing.name);
      setSystem(existing.system);
      setBaseUrl(existing.baseUrl);
      setAuthToken("");
      setUsername(existing.username ?? "");
      setPassword("");
      setProjectKey(existing.projectKey ?? "");
      setIssueType(existing.defaultIssueType ?? "");
      setWebhookSecret("");
      setEnabled(existing.enabled);
    }
  }, [existing]);

  async function onSave() {
    const req: ItsmConfigRequest = {
      code, name, system, baseUrl,
      authToken: authToken || undefined,
      username: username || undefined,
      password: password || undefined,
      projectKey: projectKey || undefined,
      defaultIssueType: issueType || undefined,
      webhookSecret: webhookSecret || undefined,
      enabled,
    };
    try {
      if (isEdit) {
        await updateMut.mutateAsync({ id: Number(id), req });
        toast.success(t("common.updated"));
      } else {
        await createMut.mutateAsync(req);
        toast.success(t("common.created"));
      }
      navigate("/settings/itsm");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  async function onTest() {
    if (!isEdit) { toast.warning(t("itsm.save_first")); return; }
    try {
      await testMut.mutateAsync(Number(id));
      toast.success(t("itsm.tested"));
    } catch (err) {
      toast.error(t("itsm.test_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  const webhookUrl = isEdit
    ? `${window.location.origin.replace(/\/$/, "")}/api/v1/itsm/webhook/${id}`
    : null;

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("itsm.edit_config") : t("itsm.new_config")}
        </h1>
        <Button variant="outline" onClick={() => navigate("/settings/itsm")}>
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
          <Field label={t("itsm.col_system")} required>
            <SelectInput value={system} onChange={(e) => setSystem(e.target.value as ItsmSystem)} options={SYSTEMS as unknown as readonly string[]} />
          </Field>
          <Field label="Base URL" required>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)}
                   placeholder={system === "JIRA" ? "https://your.atlassian.net" : "https://yourinstance.service-now.com"} />
          </Field>
          <Field label="Project key / Table" required>
            <Input value={projectKey} onChange={(e) => setProjectKey(e.target.value)}
                   placeholder={system === "JIRA" ? "OPS" : "incident"} />
          </Field>
          <Field label="Issue type">
            <Input value={issueType} onChange={(e) => setIssueType(e.target.value)}
                   placeholder={system === "JIRA" ? "Incident / Task" : "—"} />
          </Field>
          <Field label="Username / Email" className="col-span-2">
            <Input value={username} onChange={(e) => setUsername(e.target.value)}
                   placeholder={system === "JIRA" ? "atlassian@email.com" : "admin"} />
          </Field>
          <Field label={`API token ${existing?.hasAuthToken ? t("itsm.has_secret_hint") : ""}`} className="col-span-2">
            <Input type="password" value={authToken} onChange={(e) => setAuthToken(e.target.value)}
                   placeholder={system === "JIRA" ? "Jira API token" : "(optional)"} />
          </Field>
          {system === "SERVICENOW" && (
            <Field label={`Password ${existing?.hasPassword ? t("itsm.has_secret_short") : ""}`} className="col-span-2">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          <Field label={`Webhook secret ${existing?.hasWebhookSecret ? t("itsm.has_secret_short") : ""}`} className="col-span-2">
            <Input type="password" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)}
                   placeholder={t("itsm.webhook_secret_placeholder")} />
          </Field>
          <Field label="Enabled" className="col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              {t("itsm.enabled_help")}
            </label>
          </Field>
        </div>

        {webhookUrl && (
          <Alert>
            <div className="text-xs">
              <div className="font-semibold mb-1">{t("itsm.webhook_url")}:</div>
              <div className="font-mono bg-slate-100 rounded p-2 break-all">{webhookUrl}</div>
              <div className="text-slate-600 mt-1">{t("itsm.webhook_help")}</div>
            </div>
          </Alert>
        )}

        {existing?.lastTestStatus === "FAILED" && existing.lastTestError && (
          <Alert variant="destructive">Last test error: {existing.lastTestError}</Alert>
        )}

        <div className="flex justify-end gap-2">
          {isEdit && (
            <Button variant="outline" onClick={onTest}>
              <Activity className="h-4 w-4 mr-1" />
              {t("itsm.test_btn")}
            </Button>
          )}
          <Button variant="outline" onClick={() => navigate("/settings/itsm")}>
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
