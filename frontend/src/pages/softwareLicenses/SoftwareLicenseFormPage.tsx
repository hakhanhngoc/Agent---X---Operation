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
  useCreateSoftwareLicense,
  useSoftwareLicenseDetail,
  useUpdateSoftwareLicense,
} from "@/hooks/useSoftwareLicenses";
import { softwareLicenseFormSchema, type SoftwareLicenseFormValues } from "@/lib/validation/softwareLicense";
import type { ApiError } from "@/lib/auth/types";
import type { CiSoftwareLicenseBase } from "@/types/inventory";

const LICENSE_TYPES = ["PERPETUAL", "SUBSCRIPTION", "CONCURRENT", "NAMED_USER", "SITE", "OEM", "TRIAL"] as const;
const CURRENCIES = ["VND", "USD", "EUR", "JPY", "SGD"] as const;

const DEFAULTS: SoftwareLicenseFormValues = {
  code: "",
  name: "",
  product: "",
  licenseType: "SUBSCRIPTION",
  status: "IN_USE",
  costCurrency: "VND",
  tags: [],
};

export function SoftwareLicenseFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useSoftwareLicenseDetail(numericId);
  const create = useCreateSoftwareLicense();
  const update = useUpdateSoftwareLicense();

  const {
    register, handleSubmit, control, reset,
    formState: { errors },
  } = useForm<SoftwareLicenseFormValues>({
    resolver: zodResolver(softwareLicenseFormSchema),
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
        product: existing.product,
        licenseType: existing.licenseType,
        licenseKey: existing.licenseKey ?? undefined,
        publisher: existing.publisher ?? undefined,
        seatsTotal: existing.seatsTotal,
        seatsUsed: existing.seatsUsed,
        purchaseDate: existing.purchaseDate ?? undefined,
        activationDate: existing.activationDate ?? undefined,
        expiryDate: existing.expiryDate ?? undefined,
        renewalDate: existing.renewalDate ?? undefined,
        costTotal: existing.costTotal,
        costCurrency: existing.costCurrency ?? "VND",
        contractNumber: existing.contractNumber ?? undefined,
        supportContact: existing.supportContact ?? undefined,
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const payload = values as CiSoftwareLicenseBase;
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/inventory/software-licenses/${numericId}`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/inventory/software-licenses/${saved.id}`);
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
        <h1 className="text-2xl font-bold text-slate-900">{isEdit ? t("software_licenses.edit_btn") : t("software_licenses.create_btn")}</h1>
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
          <Field label={t("common.field.product")} required className="md:col-span-2" error={errors.product}>
            <Input {...register("product")} placeholder="Microsoft Office 365 E3" />
          </Field>
          <Field label={t("common.field.description")} className="md:col-span-2" error={errors.description}>
            <Input {...register("description")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("software_licenses.section.info")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("common.field.type")} required error={errors.licenseType}>
            <SelectInput {...register("licenseType")} options={LICENSE_TYPES} />
          </Field>
          <Field label="Publisher" error={errors.publisher}><Input {...register("publisher")} /></Field>
          <Field label="License key" error={errors.licenseKey}>
            <Input {...register("licenseKey")} type="password" />
          </Field>
          <Field label="Seats total" error={errors.seatsTotal}>
            <Input type="number" min={0} {...register("seatsTotal", { valueAsNumber: true })} />
          </Field>
          <Field label="Seats used" error={errors.seatsUsed}>
            <Input type="number" min={0} {...register("seatsUsed", { valueAsNumber: true })} />
          </Field>
          <Field label="Contract number" error={errors.contractNumber}>
            <Input {...register("contractNumber")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("software_licenses.section.validity_cost")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="Purchase date" error={errors.purchaseDate}><Input type="date" {...register("purchaseDate")} /></Field>
          <Field label="Activation date" error={errors.activationDate}><Input type="date" {...register("activationDate")} /></Field>
          <Field label="Expiry date" error={errors.expiryDate}><Input type="date" {...register("expiryDate")} /></Field>
          <Field label="Renewal date" error={errors.renewalDate}><Input type="date" {...register("renewalDate")} /></Field>
          <Field label="Cost total" error={errors.costTotal}>
            <Input type="number" step="0.01" min={0} {...register("costTotal", { valueAsNumber: true })} />
          </Field>
          <Field label="Currency"><SelectInput {...register("costCurrency")} options={CURRENCIES} /></Field>
          <Field label="Support contact" className="md:col-span-3" error={errors.supportContact}>
            <Input {...register("supportContact")} placeholder="support@vendor.com / +84..." />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("common.section.classification")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("common.field.status")}><SelectInput {...register("status")} options={STATUS_OPTIONS} /></Field>
          <Field label={t("common.field.environment")}><SelectInput {...register("environment")} options={ENV_OPTIONS} allowBlank /></Field>
          <Field label={t("common.field.criticality")}><SelectInput {...register("businessCriticality")} options={CRIT_OPTIONS} allowBlank /></Field>
          <Field label="Vendor" error={errors.vendor}><Input {...register("vendor")} /></Field>
          <Field label="Tech owner">
            <Controller control={control} name="technicalOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />} />
          </Field>
          <Field label="Business owner">
            <Controller control={control} name="businessOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />} />
          </Field>
          <Field label="Tags" className="md:col-span-3">
            <Controller control={control} name="tags"
              render={({ field }) => <TagInput value={field.value ?? []} onChange={field.onChange} />} />
          </Field>
        </CardContent>
      </Card>
    </form>
  );
}
