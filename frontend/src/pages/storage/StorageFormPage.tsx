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
import { useCreateStorage, useStorageDetail, useUpdateStorage } from "@/hooks/useStorage";
import { storageFormSchema, type StorageFormValues } from "@/lib/validation/storage";
import type { ApiError } from "@/lib/auth/types";
import type { CiStorageBase } from "@/types/inventory";

const STORAGE_TYPES = ["SAN", "NAS", "OBJECT", "DAS", "BLOCK", "FILE"] as const;

const DEFAULTS: StorageFormValues = {
  code: "",
  name: "",
  storageType: "SAN",
  status: "PLANNED",
  tags: [],
};

export function StorageFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useStorageDetail(numericId);
  const create = useCreateStorage();
  const update = useUpdateStorage();

  const {
    register, handleSubmit, control, reset,
    formState: { errors },
  } = useForm<StorageFormValues>({
    resolver: zodResolver(storageFormSchema),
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
        storageType: existing.storageType,
        model: existing.model ?? undefined,
        serialNumber: existing.serialNumber ?? undefined,
        capacityTb: existing.capacityTb,
        usedTb: existing.usedTb,
        protocol: existing.protocol ?? undefined,
        raidLevel: existing.raidLevel ?? undefined,
        iopsMax: existing.iopsMax,
        throughputMbps: existing.throughputMbps,
        mgmtUrl: existing.mgmtUrl ?? undefined,
        location: existing.location ?? undefined,
        installDate: existing.installDate ?? undefined,
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const payload = values as CiStorageBase;
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/inventory/storage/${numericId}`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/inventory/storage/${saved.id}`);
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
        <h1 className="text-2xl font-bold text-slate-900">{isEdit ? t("storage.edit_btn") : t("storage.create_btn")}</h1>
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
          <Field label={t("common.field.description")} className="md:col-span-2" error={errors.description}><Input {...register("description")} /></Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("storage.section.info")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("common.field.type")} required error={errors.storageType}>
            <SelectInput {...register("storageType")} options={STORAGE_TYPES} />
          </Field>
          <Field label="Vendor" error={errors.vendor}><Input {...register("vendor")} /></Field>
          <Field label="Model" error={errors.model}><Input {...register("model")} /></Field>
          <Field label="Serial" error={errors.serialNumber}><Input {...register("serialNumber")} /></Field>
          <Field label="Capacity (TB)" error={errors.capacityTb}>
            <Input type="number" step="0.01" min={0} {...register("capacityTb", { valueAsNumber: true })} />
          </Field>
          <Field label="Used (TB)" error={errors.usedTb}>
            <Input type="number" step="0.01" min={0} {...register("usedTb", { valueAsNumber: true })} />
          </Field>
          <Field label="Protocol" error={errors.protocol}><Input {...register("protocol")} placeholder="NFS, iSCSI, FC, S3..." /></Field>
          <Field label="RAID" error={errors.raidLevel}><Input {...register("raidLevel")} placeholder="RAID5, RAID6..." /></Field>
          <Field label="IOPS max" error={errors.iopsMax}>
            <Input type="number" min={1} {...register("iopsMax", { valueAsNumber: true })} />
          </Field>
          <Field label="Throughput (MB/s)" error={errors.throughputMbps}>
            <Input type="number" min={1} {...register("throughputMbps", { valueAsNumber: true })} />
          </Field>
          <Field label="Mgmt URL" error={errors.mgmtUrl}><Input {...register("mgmtUrl")} /></Field>
          <Field label={t("common.field.location")} error={errors.location}><Input {...register("location")} /></Field>
          <Field label="Install date" error={errors.installDate}>
            <Input type="date" {...register("installDate")} />
          </Field>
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
