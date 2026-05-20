import { forwardRef, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm, Controller, type FieldError } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AxiosError } from "axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Alert } from "@/components/ui/Alert";
import { TagInput } from "@/components/ui/TagInput";
import { UserSelect } from "@/components/ui/UserSelect";
import { useToast } from "@/components/ui/Toaster";
import { FormError } from "@/components/forms/FormError";
import { useApplicationDetail, useCreateApplication, useUpdateApplication } from "@/hooks/useApplications";
import { applicationFormSchema, type ApplicationFormValues } from "@/lib/validation/application";
import type { ApiError } from "@/lib/auth/types";
import type { CiApplicationBase } from "@/types/inventory";

const ENV = ["PROD", "STAGING", "DEV", "TEST"] as const;
const STATUS = ["PLANNED", "PROCURED", "IN_USE", "MAINTENANCE", "RETIRED", "DISPOSED"] as const;
const CRIT = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const APP_TYPES = ["WEB", "MOBILE", "DESKTOP", "MICROSERVICE", "BATCH_JOB"] as const;
const LICENSE_TYPES = ["PER_USER", "PER_CORE", "SUBSCRIPTION", "PERPETUAL"] as const;

const DEFAULTS: ApplicationFormValues = {
  code: "",
  name: "",
  appName: "",
  status: "PLANNED",
  tags: [],
};

export function ApplicationFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useApplicationDetail(numericId);
  const create = useCreateApplication();
  const update = useUpdateApplication();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationFormSchema),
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
        tags: existing.tags ?? [],
        appName: existing.appName,
        version: existing.version ?? undefined,
        appType: existing.appType,
        url: existing.url ?? undefined,
        techStack: existing.techStack ?? undefined,
        framework: existing.framework ?? undefined,
        repositoryUrl: existing.repositoryUrl ?? undefined,
        cicdPipelineUrl: existing.cicdPipelineUrl ?? undefined,
        licenseType: existing.licenseType,
        licenseCount: existing.licenseCount,
        licenseExpiryDate: existing.licenseExpiryDate ?? undefined,
        department: existing.department ?? undefined,
        userCount: existing.userCount,
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const payload = values as CiApplicationBase;
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/inventory/applications/${numericId}`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/inventory/applications/${saved.id}`);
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
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("applications.edit") : t("applications.create")}
        </h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>{t("common.save")}</Button>
        </div>
      </div>

      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <Card>
        <CardHeader><CardTitle>{t("servers.section.identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("applications.code")} required error={errors.code}>
            <Input disabled={isEdit} {...register("code")} />
          </Field>
          <Field label={t("applications.name")} required error={errors.name}>
            <Input {...register("name")} />
          </Field>
          <Field label={t("applications.app_name")} required error={errors.appName}>
            <Input {...register("appName")} />
          </Field>
          <Field label={t("applications.version")} error={errors.version}>
            <Input {...register("version")} />
          </Field>
          <Field label={t("servers.description")} className="md:col-span-2" error={errors.description}>
            <Input {...register("description")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("applications.section.tech")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("applications.app_type")} error={errors.appType}>
            <SelectInput {...register("appType")} options={[...APP_TYPES]} allowBlank />
          </Field>
          <Field label="URL" error={errors.url}>
            <Input type="url" {...register("url")} placeholder="https://..." />
          </Field>
          <Field label={t("applications.tech_stack")} error={errors.techStack}>
            <Input {...register("techStack")} />
          </Field>
          <Field label={t("applications.framework")} error={errors.framework}>
            <Input {...register("framework")} />
          </Field>
          <Field label={t("applications.repo_url")} error={errors.repositoryUrl}>
            <Input type="url" {...register("repositoryUrl")} placeholder="https://..." />
          </Field>
          <Field label={t("applications.cicd_url")} error={errors.cicdPipelineUrl}>
            <Input type="url" {...register("cicdPipelineUrl")} placeholder="https://..." />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("servers.section.classification")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("servers.status")} error={errors.status}>
            <SelectInput {...register("status")} options={[...STATUS]} />
          </Field>
          <Field label={t("servers.environment")} error={errors.environment}>
            <SelectInput {...register("environment")} options={[...ENV]} allowBlank />
          </Field>
          <Field label={t("servers.criticality")} error={errors.businessCriticality}>
            <SelectInput {...register("businessCriticality")} options={[...CRIT]} allowBlank />
          </Field>
          <Field label={t("servers.tech_owner")}>
            <Controller
              control={control}
              name="technicalOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
          <Field label={t("servers.biz_owner")}>
            <Controller
              control={control}
              name="businessOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
          <Field label={t("servers.tags")}>
            <Controller
              control={control}
              name="tags"
              render={({ field }) => (
                <TagInput value={field.value ?? []} onChange={field.onChange} />
              )}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("applications.section.license")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("applications.license_type")} error={errors.licenseType}>
            <SelectInput {...register("licenseType")} options={[...LICENSE_TYPES]} allowBlank />
          </Field>
          <Field label={t("applications.license_count")} error={errors.licenseCount}>
            <Input type="number" min={0} {...register("licenseCount", { valueAsNumber: true })} />
          </Field>
          <Field label={t("applications.license_expiry")} error={errors.licenseExpiryDate}>
            <Input type="date" {...register("licenseExpiryDate")} />
          </Field>
          <Field label={t("applications.department")} error={errors.department}>
            <Input {...register("department")} />
          </Field>
          <Field label={t("applications.user_count")} error={errors.userCount}>
            <Input type="number" min={0} {...register("userCount", { valueAsNumber: true })} />
          </Field>
        </CardContent>
      </Card>
    </form>
  );
}

function Field({
  label, required, children, className, error,
}: {
  label: string; required?: boolean; children: React.ReactNode; className?: string; error?: FieldError;
}) {
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <Label>{label}{required && <span className="text-red-600 ml-0.5">*</span>}</Label>
      {children}
      <FormError error={error} />
    </div>
  );
}

const SelectInput = forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { options: string[]; allowBlank?: boolean }
>(({ options, allowBlank, ...rest }, ref) => (
  <select
    ref={ref}
    className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
    {...rest}
  >
    {allowBlank && <option value="">—</option>}
    {options.map((o) => (
      <option key={o} value={o}>{o}</option>
    ))}
  </select>
));
SelectInput.displayName = "SelectInput";
