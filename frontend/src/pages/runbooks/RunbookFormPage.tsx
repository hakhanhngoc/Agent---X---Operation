import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import { useCreateRunbook, useRunbookDetail, useUpdateRunbook } from "@/hooks/useRunbooks";

const RESOURCE_TYPES = [
  "", "SERVER", "DATABASE", "APPLICATION", "NETWORK_DEVICE",
  "STORAGE", "CLOUD_RESOURCE", "SOFTWARE_LICENSE", "SSL_CERTIFICATE"
] as const;

export function RunbookFormPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const isEdit = id != null;
  const navigate = useNavigate();
  const toast = useToast();
  const { data: existing } = useRunbookDetail(isEdit ? Number(id) : undefined);
  const createMut = useCreateRunbook();
  const updateMut = useUpdateRunbook();

  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tagsStr, setTagsStr] = useState("");
  const [resourceType, setResourceType] = useState("");

  useEffect(() => {
    if (existing) {
      setCode(existing.code);
      setTitle(existing.title);
      setBody(existing.body ?? "");
      setTagsStr(existing.tags.join(", "));
      setResourceType(existing.appliesToResourceType ?? "");
    }
  }, [existing]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !title.trim() || !body.trim()) return;
    const tags = tagsStr.split(",").map(s => s.trim()).filter(Boolean);
    const req = {
      code: code.trim(),
      title: title.trim(),
      body,
      tags: tags.length > 0 ? tags : undefined,
      appliesToResourceType: resourceType || undefined,
    };
    try {
      if (isEdit) {
        await updateMut.mutateAsync({ id: Number(id), req });
        toast.success(t("runbooks.updated"));
      } else {
        await createMut.mutateAsync(req);
        toast.success(t("runbooks.created"));
      }
      navigate("/runbooks");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("runbooks.edit_title") : t("runbooks.new_title")}
        </h1>
        <Button variant="outline" onClick={() => navigate("/runbooks")}>
          <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
        </Button>
      </div>

      <form onSubmit={onSubmit} className="space-y-3 bg-white border border-slate-200 rounded-md p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("runbooks.field_code")} required>
            <Input value={code} onChange={(e) => setCode(e.target.value)} disabled={isEdit} />
          </Field>
          <Field label={t("runbooks.field_resource_type")}>
            <SelectInput
              value={resourceType}
              onChange={(e) => setResourceType(e.target.value)}
              options={RESOURCE_TYPES as unknown as readonly string[]}
            />
          </Field>
          <Field label={t("runbooks.field_title")} required className="col-span-2">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label={t("runbooks.field_tags")} className="col-span-2">
            <Input value={tagsStr} onChange={(e) => setTagsStr(e.target.value)} placeholder="server, down, infra" />
          </Field>
          <Field label={t("runbooks.field_body")} required className="col-span-2">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={20}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              placeholder={t("runbooks.body_placeholder")}
            />
          </Field>
        </div>

        {(!code.trim() || !title.trim() || !body.trim()) && (
          <Alert>{t("runbooks.fields_required")}</Alert>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate("/runbooks")}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!code.trim() || !title.trim() || !body.trim()}>
            <Save className="h-4 w-4 mr-1" />{t("common.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
