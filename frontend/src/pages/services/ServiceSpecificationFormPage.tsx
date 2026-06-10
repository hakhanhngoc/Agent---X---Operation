import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AxiosError } from "axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TagInput } from "@/components/ui/TagInput";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import { useServiceSpecDetail, useCreateServiceSpec, useUpdateServiceSpec } from "@/hooks/useServices";
import { serviceSpecFormSchema, type ServiceSpecFormValues } from "@/lib/validation/service";
import type { ApiError } from "@/lib/auth/types";

const TYPE_OPTIONS = ["CFS", "RFS"] as const;

const DEFAULTS: Partial<ServiceSpecFormValues> = {
  specType: "CFS",
  versionLabel: "1.0",
  isBundle: false,
  isActive: true,
  tags: [],
};

export function ServiceSpecificationFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useServiceSpecDetail(numericId);
  const create = useCreateServiceSpec();
  const update = useUpdateServiceSpec();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<ServiceSpecFormValues>({
    resolver: zodResolver(serviceSpecFormSchema),
    defaultValues: DEFAULTS,
  });

  useEffect(() => {
    if (existing && isEdit) {
      reset({
        code: existing.code,
        name: existing.name,
        description: existing.description ?? undefined,
        specType: existing.specType,
        category: existing.category ?? undefined,
        versionLabel: existing.versionLabel,
        isBundle: existing.isBundle ?? false,
        defaultSlaTargetPct: existing.defaultSlaTargetPct,
        isActive: existing.isActive ?? true,
        tags: existing.tags ?? [],
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const payload = { ...values, characteristicsSchema: existing?.characteristicsSchema };
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate("/service-specifications");
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate("/service-specifications");
      }
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      toast.error(t("common.operation_failed"), ax.response?.data?.message ?? ax.message);
    }
  });

  return (
    <form onSubmit={onSubmit} className="w-full space-y-4" noValidate>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("service_specs.edit") : t("service_specs.create")}
        </h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>{t("common.save")}</Button>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>{t("service_specs.section.identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Code" required error={errors.code}>
            <Input disabled={isEdit} {...register("code")} placeholder="SPEC-FTTH-100M" />
          </Field>
          <Field label="Name" required error={errors.name}>
            <Input {...register("name")} />
          </Field>
          <Field label="Type" required>
            <SelectInput {...register("specType")} options={TYPE_OPTIONS} />
          </Field>
          <Field label="Category" error={errors.category}>
            <Input {...register("category")} placeholder="Connectivity / Voice / 5G Slice" />
          </Field>
          <Field label="Version" error={errors.versionLabel}>
            <Input {...register("versionLabel")} placeholder="1.0" />
          </Field>
          <Field label="Default SLA target (%)" error={errors.defaultSlaTargetPct}>
            <Input type="number" step="0.01" min={0} max={100} {...register("defaultSlaTargetPct", { valueAsNumber: true })} placeholder="99.9" />
          </Field>
          <Field label="Description" className="md:col-span-2">
            <Input {...register("description")} />
          </Field>
          <Field label="Tags" className="md:col-span-2">
            <Controller
              control={control}
              name="tags"
              render={({ field }) => <TagInput value={field.value ?? []} onChange={field.onChange} />}
            />
          </Field>
          <Field label="Is bundle">
            <label className="flex items-center gap-2 h-10 cursor-pointer">
              <input type="checkbox" {...register("isBundle")} />
              <span className="text-sm text-slate-600">{t("service_specs.bundle_hint")}</span>
            </label>
          </Field>
          <Field label="Active">
            <label className="flex items-center gap-2 h-10 cursor-pointer">
              <input type="checkbox" {...register("isActive")} />
              <span className="text-sm text-slate-600">{t("service_specs.active_hint")}</span>
            </label>
          </Field>
        </CardContent>
      </Card>
    </form>
  );
}
