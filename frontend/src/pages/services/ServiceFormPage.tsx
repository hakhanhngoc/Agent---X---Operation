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
import { UserSelect } from "@/components/ui/UserSelect";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput, CRIT_OPTIONS } from "@/components/forms/FormFields";
import { useServiceDetail, useCreateService, useUpdateService, useServiceSpecsActive } from "@/hooks/useServices";
import { serviceFormSchema, type ServiceFormValues } from "@/lib/validation/service";
import type { ApiError } from "@/lib/auth/types";
import type { ServiceRequest } from "@/types/service";

const TYPE_OPTIONS = ["CFS", "RFS"] as const;

const DEFAULTS: Partial<ServiceFormValues> = {
  serviceType: "CFS",
  businessCriticality: "CRITICAL",
  tags: [],
};

export function ServiceFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useServiceDetail(numericId);
  const create = useCreateService();
  const update = useUpdateService();

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    formState: { errors },
  } = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: DEFAULTS,
  });

  const serviceType = watch("serviceType");
  const { data: specs } = useServiceSpecsActive(serviceType);

  useEffect(() => {
    if (existing && isEdit) {
      reset({
        code: existing.code,
        name: existing.name,
        description: existing.description ?? undefined,
        serviceType: existing.serviceType,
        specificationId: existing.specificationId,
        customerName: existing.customerName ?? undefined,
        customerRef: existing.customerRef ?? undefined,
        businessCriticality: existing.businessCriticality,
        slaTargetPct: existing.slaTargetPct,
        startDate: existing.startDate ?? undefined,
        endDate: existing.endDate ?? undefined,
        technicalOwnerId: existing.technicalOwnerId,
        businessOwnerId: existing.businessOwnerId,
        tags: existing.tags ?? [],
        notes: existing.notes ?? undefined,
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const payload = values as unknown as ServiceRequest;
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/services/${numericId}`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/services/${saved.id}`);
      }
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      toast.error(t("common.operation_failed"), msg);
    }
  });

  return (
    <form onSubmit={onSubmit} className="w-full space-y-4" noValidate>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("services.edit") : t("services.create")}
        </h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>{t("common.save")}</Button>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>{t("services.section.identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("services.field.code")} required error={errors.code}>
            <Input disabled={isEdit} {...register("code")} placeholder="SVC-INET-001" />
          </Field>
          <Field label={t("services.field.name")} required error={errors.name}>
            <Input {...register("name")} />
          </Field>
          <Field label={t("services.field.type")} required>
            <SelectInput {...register("serviceType")} options={TYPE_OPTIONS} />
          </Field>
          <Field label={t("services.field.specification")}>
            <select
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              {...register("specificationId", { valueAsNumber: true })}
            >
              <option value="">—</option>
              {specs?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("services.field.description")} className="md:col-span-2" error={errors.description}>
            <Input {...register("description")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("services.section.customer")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("services.field.customer_name")} error={errors.customerName}>
            <Input {...register("customerName")} />
          </Field>
          <Field label={t("services.field.customer_ref")} error={errors.customerRef}>
            <Input {...register("customerRef")} placeholder="CRM-12345" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("services.section.classification")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("services.field.criticality")} error={errors.businessCriticality}>
            <SelectInput {...register("businessCriticality")} options={CRIT_OPTIONS} allowBlank />
          </Field>
          <Field label={t("services.field.sla_target")} error={errors.slaTargetPct}>
            <Input type="number" step="0.01" min={0} max={100} {...register("slaTargetPct", { valueAsNumber: true })} placeholder="99.9" />
          </Field>
          <Field label={t("services.field.start_date")} error={errors.startDate}>
            <Input type="date" {...register("startDate")} />
          </Field>
          <Field label={t("services.field.end_date")} error={errors.endDate}>
            <Input type="date" {...register("endDate")} />
          </Field>
          <Field label={t("services.field.tech_owner")}>
            <Controller
              control={control}
              name="technicalOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
          <Field label={t("services.field.biz_owner")}>
            <Controller
              control={control}
              name="businessOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
          <Field label={t("services.field.tags")} className="md:col-span-3">
            <Controller
              control={control}
              name="tags"
              render={({ field }) => <TagInput value={field.value ?? []} onChange={field.onChange} />}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("services.section.notes")}</CardTitle></CardHeader>
        <CardContent>
          <Field label={t("services.field.notes")}>
            <textarea
              className="flex w-full min-h-[80px] rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              {...register("notes")}
            />
          </Field>
        </CardContent>
      </Card>
    </form>
  );
}

