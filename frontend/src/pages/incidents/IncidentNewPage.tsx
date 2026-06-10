import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import { useOpenIncident } from "@/hooks/useIncidents";
import type { IncidentSeverity } from "@/types/incident";

const SEVERITY_OPTIONS = ["ERROR", "WARNING", "INFO"] as const;

export function IncidentNewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const openMut = useOpenIncident();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<IncidentSeverity>("WARNING");
  const [ciIdStr, setCiIdStr] = useState("");

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const ciId = ciIdStr.trim() ? Number(ciIdStr) : undefined;
      const inc = await openMut.mutateAsync({
        title: title.trim(),
        description: description.trim() || undefined,
        severity,
        ciId,
        source: "MANUAL",
      });
      toast.success(t("incidents.opened"));
      navigate(`/incidents/${inc.id}`);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("incidents.new_title")}</h1>
        <Button variant="outline" onClick={() => navigate("/incidents")}>
          <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
        </Button>
      </div>

      <form onSubmit={onSubmit} className="space-y-3 bg-white border border-slate-200 rounded-md p-4">
        <Field label={t("incidents.field_title")} required>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("incidents.field_severity")} required>
            <SelectInput
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
              options={SEVERITY_OPTIONS as unknown as readonly string[]}
            />
          </Field>
          <Field label={t("incidents.field_ci_source")}>
            <Input
              type="number"
              value={ciIdStr}
              onChange={(e) => setCiIdStr(e.target.value)}
              placeholder={t("incidents.ci_id_placeholder")}
            />
          </Field>
        </div>
        <Field label={t("incidents.field_description")}>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </Field>

        {!title.trim() && (
          <Alert>{t("incidents.title_required")}</Alert>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate("/incidents")}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!title.trim() || openMut.isPending}>
            <Save className="h-4 w-4 mr-1" />{t("common.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
