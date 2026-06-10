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
  useCreateNetworkDevice,
  useNetworkDeviceDetail,
  useUpdateNetworkDevice,
} from "@/hooks/useNetworkDevices";
import {
  networkDeviceFormSchema,
  type NetworkDeviceFormValues,
} from "@/lib/validation/networkDevice";
import type { ApiError } from "@/lib/auth/types";
import type { CiNetworkDeviceBase } from "@/types/inventory";

const DEVICE_TYPES = ["SWITCH", "ROUTER", "FIREWALL", "LOAD_BALANCER", "AP", "MODEM", "GATEWAY", "VPN", "IDS_IPS"] as const;

const DEFAULTS: NetworkDeviceFormValues = {
  code: "",
  name: "",
  deviceType: "SWITCH",
  status: "PLANNED",
  tags: [],
};

export function NetworkDeviceFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useNetworkDeviceDetail(numericId);
  const create = useCreateNetworkDevice();
  const update = useUpdateNetworkDevice();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<NetworkDeviceFormValues>({
    resolver: zodResolver(networkDeviceFormSchema),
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
        deviceType: existing.deviceType,
        model: existing.model ?? undefined,
        serialNumber: existing.serialNumber ?? undefined,
        mgmtIp: existing.mgmtIp ?? undefined,
        mgmtVlan: existing.mgmtVlan,
        portCount: existing.portCount,
        firmwareVersion: existing.firmwareVersion ?? undefined,
        licenseTier: existing.licenseTier ?? undefined,
        location: existing.location ?? undefined,
        rack: existing.rack ?? undefined,
        rackUnit: existing.rackUnit,
        powerWatts: existing.powerWatts,
        installDate: existing.installDate ?? undefined,
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const payload = values as CiNetworkDeviceBase;
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/inventory/network-devices/${numericId}`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/inventory/network-devices/${saved.id}`);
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
          {isEdit ? t("network_devices.edit_btn") : t("network_devices.create_btn")}
        </h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>{t("common.save")}</Button>
        </div>
      </div>

      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <Card>
        <CardHeader><CardTitle>{t("common.section.identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Code" required error={errors.code}>
            <Input disabled={isEdit} {...register("code")} />
          </Field>
          <Field label={t("common.field.name")} required error={errors.name}>
            <Input {...register("name")} />
          </Field>
          <Field label={t("common.field.description")} className="md:col-span-2" error={errors.description}>
            <Input {...register("description")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("network_devices.section.device_info")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("network_devices.device_type")} required error={errors.deviceType}>
            <SelectInput {...register("deviceType")} options={DEVICE_TYPES} />
          </Field>
          <Field label="Vendor" error={errors.vendor}>
            <Input {...register("vendor")} />
          </Field>
          <Field label="Model" error={errors.model}>
            <Input {...register("model")} />
          </Field>
          <Field label="Serial" error={errors.serialNumber}>
            <Input {...register("serialNumber")} />
          </Field>
          <Field label="Mgmt IP" error={errors.mgmtIp}>
            <Input {...register("mgmtIp")} placeholder="10.0.0.1" />
          </Field>
          <Field label="Mgmt VLAN" error={errors.mgmtVlan}>
            <Input type="number" min={1} max={4094} {...register("mgmtVlan", { valueAsNumber: true })} />
          </Field>
          <Field label={t("network_devices.port_count")} error={errors.portCount}>
            <Input type="number" min={1} {...register("portCount", { valueAsNumber: true })} />
          </Field>
          <Field label="Firmware" error={errors.firmwareVersion}>
            <Input {...register("firmwareVersion")} />
          </Field>
          <Field label="License tier" error={errors.licenseTier}>
            <Input {...register("licenseTier")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("network_devices.section.location_classification")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("common.field.location")} error={errors.location}>
            <Input {...register("location")} />
          </Field>
          <Field label="Rack" error={errors.rack}>
            <Input {...register("rack")} />
          </Field>
          <Field label="U position" error={errors.rackUnit}>
            <Input type="number" min={1} {...register("rackUnit", { valueAsNumber: true })} />
          </Field>
          <Field label="Power (W)" error={errors.powerWatts}>
            <Input type="number" min={1} {...register("powerWatts", { valueAsNumber: true })} />
          </Field>
          <Field label="Install date" error={errors.installDate}>
            <Input type="date" {...register("installDate")} />
          </Field>
          <Field label={t("common.field.status")} error={errors.status}>
            <SelectInput {...register("status")} options={STATUS_OPTIONS} />
          </Field>
          <Field label={t("common.field.environment")} error={errors.environment}>
            <SelectInput {...register("environment")} options={ENV_OPTIONS} allowBlank />
          </Field>
          <Field label={t("common.field.criticality")} error={errors.businessCriticality}>
            <SelectInput {...register("businessCriticality")} options={CRIT_OPTIONS} allowBlank />
          </Field>
          <Field label="Tech owner">
            <Controller control={control} name="technicalOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />} />
          </Field>
          <Field label="Business owner">
            <Controller control={control} name="businessOwnerId"
              render={({ field }) => <UserSelect value={field.value} onChange={field.onChange} />} />
          </Field>
          <Field label="Tags" className="md:col-span-2">
            <Controller control={control} name="tags"
              render={({ field }) => <TagInput value={field.value ?? []} onChange={field.onChange} />} />
          </Field>
        </CardContent>
      </Card>
    </form>
  );
}
