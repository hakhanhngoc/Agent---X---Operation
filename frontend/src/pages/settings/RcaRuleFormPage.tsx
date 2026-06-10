import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import {
  useCreateRcaRule, useRcaRuleDetail, useRcaStrategies, useUpdateRcaRule
} from "@/hooks/useRcaRules";
import { useRunbookList } from "@/hooks/useRunbooks";
import type { RcaStrategy } from "@/types/rcaRule";

const SEVERITY_OPTIONS = ["", "ERROR", "WARNING", "INFO"] as const;
const RESOURCE_TYPES = [
  "", "SERVER", "DATABASE", "APPLICATION", "NETWORK_DEVICE",
  "STORAGE", "CLOUD_RESOURCE", "SOFTWARE_LICENSE", "SSL_CERTIFICATE"
] as const;

const COMMON_EVENT_TYPES = [
  "*", "CI_HEALTH_DOWN", "CI_HEALTH_RECOVERED", "CI_STATUS_CHANGED",
  "SSL_EXPIRING", "SSL_EXPIRED",
  "LICENSE_EXPIRING", "LICENSE_EXPIRED",
  "CONTRACT_EXPIRING", "CONTRACT_EXPIRED",
  "INCIDENT_OPENED",
];

export function RcaRuleFormPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const isEdit = id != null;
  const navigate = useNavigate();
  const toast = useToast();
  const { data: existing } = useRcaRuleDetail(isEdit ? Number(id) : undefined);
  const { data: strategies = ["SELF", "UPSTREAM", "DOWNSTREAM", "TAG_MATCH", "SAME_DC"] } = useRcaStrategies();
  const { data: runbooks } = useRunbookList(undefined, undefined, 0, 100);
  const createMut = useCreateRcaRule();
  const updateMut = useUpdateRcaRule();

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [priority, setPriority] = useState(100);
  const [whenEventType, setWhenEventType] = useState("");
  const [whenSeverity, setWhenSeverity] = useState("");
  const [whenResourceType, setWhenResourceType] = useState("");
  const [whenTag, setWhenTag] = useState("");
  const [strategy, setStrategy] = useState<RcaStrategy>("SELF");
  const [weight, setWeight] = useState(50);
  const [maxDepth, setMaxDepth] = useState(3);
  const [runbookId, setRunbookId] = useState<string>("");

  useEffect(() => {
    if (existing) {
      setCode(existing.code);
      setName(existing.name);
      setDescription(existing.description ?? "");
      setEnabled(existing.enabled);
      setPriority(existing.priority);
      setWhenEventType(existing.whenEventType ?? "");
      setWhenSeverity(existing.whenSeverity ?? "");
      setWhenResourceType(existing.whenResourceType ?? "");
      setWhenTag(existing.whenTag ?? "");
      setStrategy(existing.thenSuspectStrategy);
      setWeight(existing.thenWeight);
      setMaxDepth(existing.thenMaxDepth);
      setRunbookId(existing.thenRunbookId ? String(existing.thenRunbookId) : "");
    }
  }, [existing]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    const req = {
      code: code.trim(), name: name.trim(),
      description: description.trim() || undefined,
      enabled, priority,
      whenEventType: whenEventType || undefined,
      whenSeverity: whenSeverity || undefined,
      whenResourceType: whenResourceType || undefined,
      whenTag: whenTag.trim() || undefined,
      thenSuspectStrategy: strategy,
      thenWeight: weight,
      thenMaxDepth: maxDepth,
      thenRunbookId: runbookId ? Number(runbookId) : undefined,
    };
    try {
      if (isEdit) {
        await updateMut.mutateAsync({ id: Number(id), req });
        toast.success(t("rca.updated"));
      } else {
        await createMut.mutateAsync(req);
        toast.success(t("rca.created"));
      }
      navigate("/settings/rca-rules");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("rca.edit_title") : t("rca.new_title")}
        </h1>
        <Button variant="outline" onClick={() => navigate("/settings/rca-rules")}>
          <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
        </Button>
      </div>

      <form onSubmit={onSubmit} className="space-y-3 bg-white border border-slate-200 rounded-md p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Code" required>
            <Input value={code} onChange={(e) => setCode(e.target.value)} disabled={isEdit} />
          </Field>
          <Field label={t("rca.field_name")} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("rca.field_description")} className="col-span-2">
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label={t("rca.field_priority")}>
            <Input type="number" value={priority} onChange={(e) => setPriority(Number(e.target.value))} />
          </Field>
          <Field label="Enabled">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              {enabled ? t("rca.field_enabled_on") : t("rca.field_enabled_off")}
            </label>
          </Field>
        </div>

        <h3 className="text-sm font-semibold pt-2">{t("rca.when_section")}</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Event type">
            <SelectInput
              value={whenEventType}
              onChange={(e) => setWhenEventType(e.target.value)}
              options={["", ...COMMON_EVENT_TYPES] as readonly string[]}
            />
          </Field>
          <Field label="Severity">
            <SelectInput
              value={whenSeverity}
              onChange={(e) => setWhenSeverity(e.target.value)}
              options={SEVERITY_OPTIONS as unknown as readonly string[]}
            />
          </Field>
          <Field label="CI resource type">
            <SelectInput
              value={whenResourceType}
              onChange={(e) => setWhenResourceType(e.target.value)}
              options={RESOURCE_TYPES as unknown as readonly string[]}
            />
          </Field>
          <Field label={t("rca.field_tag")}>
            <Input value={whenTag} onChange={(e) => setWhenTag(e.target.value)} />
          </Field>
        </div>

        <h3 className="text-sm font-semibold pt-2">THEN — sinh suspect</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Strategy" required>
            <SelectInput
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as RcaStrategy)}
              options={strategies as unknown as readonly string[]}
            />
          </Field>
          <Field label="Weight (1-1000)">
            <Input type="number" value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
          </Field>
          <Field label={t("rca.field_max_depth")}>
            <Input type="number" value={maxDepth} onChange={(e) => setMaxDepth(Number(e.target.value))} />
          </Field>
          <Field label={t("rca.field_suggested_runbook")}>
            <select
              value={runbookId}
              onChange={(e) => setRunbookId(e.target.value)}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">—</option>
              {runbooks?.content.map((rb) => (
                <option key={rb.id} value={rb.id}>{rb.code} — {rb.title}</option>
              ))}
            </select>
          </Field>
        </div>

        {(!code.trim() || !name.trim()) && (
          <Alert>{t("rca.rule_required")}</Alert>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate("/settings/rca-rules")}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!code.trim() || !name.trim()}>
            <Save className="h-4 w-4 mr-1" />{t("common.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
