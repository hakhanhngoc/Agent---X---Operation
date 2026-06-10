import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AxiosError } from "axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { TagInput } from "@/components/ui/TagInput";
import { UserSelect } from "@/components/ui/UserSelect";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput, STATUS_OPTIONS, ENV_OPTIONS, CRIT_OPTIONS } from "@/components/forms/FormFields";
import {
  useCreateCloudResource,
  useCloudResourceDetail,
  useUpdateCloudResource,
} from "@/hooks/useCloudResources";
import { cloudResourceFormSchema, type CloudResourceFormValues } from "@/lib/validation/cloudResource";
import type { ApiError } from "@/lib/auth/types";
import type { CiCloudResourceBase } from "@/types/inventory";

const PROVIDERS = ["AWS", "AZURE", "GCP", "OCI", "FPT_CLOUD", "VIETTEL_CLOUD", "VNG_CLOUD"] as const;
const CURRENCIES = ["USD", "VND", "EUR"] as const;

const DEFAULTS: CloudResourceFormValues = {
  code: "",
  name: "",
  provider: "AWS",
  resourceKind: "",
  status: "IN_USE",
  costCurrency: "USD",
  tags: [],
};

export function CloudResourceFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useCloudResourceDetail(numericId);
  const create = useCreateCloudResource();
  const update = useUpdateCloudResource();

  const {
    register, handleSubmit, control, reset,
    formState: { errors },
  } = useForm<CloudResourceFormValues>({
    resolver: zodResolver(cloudResourceFormSchema),
    defaultValues: DEFAULTS,
  });

  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (existing && isEdit) {
      reset({
        code: existing.code,
        name: existing.name,
        description: existing.description ?? undefined,
        status: existing.status,
        environment: existing.environment,
        businessCriticality: existing.businessCriticality,
        technicalOwnerId: existing.technicalOwnerId,
        businessOwnerId: existing.businessOwnerId,
        vendor: existing.vendor ?? undefined,
        tags: existing.tags ?? [],
        provider: existing.provider,
        resourceKind: existing.resourceKind,
        region: existing.region ?? undefined,
        accountId: existing.accountId ?? undefined,
        resourceId: existing.resourceId ?? undefined,
        instanceType: existing.instanceType ?? undefined,
        state: existing.state ?? undefined,
        costCurrency: existing.costCurrency ?? "USD",
        costMonthly: existing.costMonthly,
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const payload = values as CiCloudResourceBase;
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/inventory/cloud-resources/${numericId}`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/inventory/cloud-resources/${saved.id}`);
      }
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      setSubmitError(msg);
      toast.error(t("common.operation_failed"), msg);
    }
  });

  return (
    <form onSubmit={onSubmit} className="max-w-4xl space-y-4" noValidate>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{isEdit ? t("cloud_resources.edit_btn") : t("cloud_resources.create_btn")}</h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>{t("common.save")}</Button>
        </div>
      </div>

      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <Card>
        <CardHeader><CardTitle>{t("common.section.identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Code" required error={errors.code}><Input disabled={isEdit} {...register("code")} /></Field>
          <Field label={t("common.field.name")} required error={errors.name}><Input {...register("name")} /></Field>
          <Field label={t("common.field.description")} className="md:col-span-2" error={errors.description}>
            <Input {...register("description")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("cloud_resources.section.info")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="Provider" required error={errors.provider}>
            <SelectInput {...register("provider")} options={PROVIDERS} />
          </Field>
          <Field label={t("cloud_resources.resource_kind")} required error={errors.resourceKind}>
            <Input {...register("resourceKind")} placeholder="EC2, S3, RDS, AKS..." />
          </Field>
          <Field label="Region" error={errors.region}>
            <Input {...register("region")} placeholder="ap-southeast-1" />
          </Field>
          <Field label="Account ID" error={errors.accountId}><Input {...register("accountId")} /></Field>
          <Field label="Resource ID (ARN)" className="md:col-span-2" error={errors.resourceId}>
            <Input {...register("resourceId")} placeholder="arn:aws:ec2:..." />
          </Field>
          <Field label="Instance type" error={errors.instanceType}>
            <Input {...register("instanceType")} placeholder="t3.medium" />
          </Field>
          <Field label="State" error={errors.state}>
            <Input {...register("state")} placeholder="running" />
          </Field>
          <Field label="Cost/month" error={errors.costMonthly}>
            <Input type="number" step="0.01" min={0} {...register("costMonthly", { valueAsNumber: true })} />
          </Field>
          <Field label="Currency"><SelectInput {...register("costCurrency")} options={CURRENCIES} /></Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("common.section.classification")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("common.field.status")}><SelectInput {...register("status")} options={STATUS_OPTIONS} /></Field>
          <Field label={t("common.field.environment")}><SelectInput {...register("environment")} options={ENV_OPTIONS} allowBlank /></Field>
          <Field label={t("common.field.criticality")}><SelectInput {...register("businessCriticality")} options={CRIT_OPTIONS} allowBlank /></Field>
          <Field label="Tech owner">
            <Controller control={control} name="technicalOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />} />
          </Field>
          <Field label="Business owner">
            <Controller control={control} name="businessOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />} />
          </Field>
          <Field label="Tags">
            <Controller control={control} name="tags"
              render={({ field }) => <TagInput value={field.value ?? []} onChange={field.onChange} />} />
          </Field>
        </CardContent>
      </Card>
    </form>
  );
}
