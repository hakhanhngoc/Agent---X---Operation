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
import { useCreateServer, useServerDetail, useUpdateServer } from "@/hooks/useServers";
import { serverFormSchema, type ServerFormValues } from "@/lib/validation/server";
import type { ApiError } from "@/lib/auth/types";
import type { CiServerBase } from "@/types/inventory";

const ENV_OPTIONS = ["PROD", "STAGING", "DEV", "TEST"] as const;
const STATUS_OPTIONS = ["PLANNED", "PROCURED", "IN_USE", "MAINTENANCE", "RETIRED", "DISPOSED"] as const;
const CRIT_OPTIONS = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const SERVER_TYPE_OPTIONS = ["PHYSICAL", "VM", "CONTAINER_HOST"] as const;
const SSH_AUTH_OPTIONS = ["SSH_KEY", "PASSWORD"] as const;

const DEFAULTS: ServerFormValues = {
  code: "",
  name: "",
  hostname: "",
  status: "PLANNED",
  tags: [],
};

export function ServerFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useServerDetail(numericId);
  const createMut = useCreateServer();
  const updateMut = useUpdateServer();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<ServerFormValues>({
    resolver: zodResolver(serverFormSchema),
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
        hostname: existing.hostname,
        fqdn: existing.fqdn ?? undefined,
        ipPrivate: existing.ipPrivate ?? undefined,
        ipPublic: existing.ipPublic ?? undefined,
        macAddress: existing.macAddress ?? undefined,
        serverType: existing.serverType,
        manufacturer: existing.manufacturer ?? undefined,
        model: existing.model ?? undefined,
        serialNumber: existing.serialNumber ?? undefined,
        cpuCores: existing.cpuCores,
        ramGb: existing.ramGb,
        diskTotalGb: existing.diskTotalGb,
        osName: existing.osName ?? undefined,
        osVersion: existing.osVersion ?? undefined,
        sshPort: existing.sshPort,
        sshUsername: existing.sshUsername ?? undefined,
        sshAuthMethod: existing.sshAuthMethod,
        sshKeyPath: existing.sshKeyPath ?? undefined,
        // KHÔNG load password — chỉ flag `hasSshPassword`. Người dùng nhập mới nếu muốn đổi.
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const payload = values as CiServerBase;
      if (isEdit && numericId) {
        const saved = await updateMut.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/inventory/servers/${numericId}`);
      } else {
        const saved = await createMut.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/inventory/servers/${saved.id}`);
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
          {isEdit ? t("servers.edit") : t("servers.create")}
        </h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={createMut.isPending || updateMut.isPending}>
            {t("common.save")}
          </Button>
        </div>
      </div>

      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <Card>
        <CardHeader><CardTitle>{t("servers.section.identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("servers.code")} required error={errors.code}>
            <Input disabled={isEdit} {...register("code")} />
          </Field>
          <Field label={t("servers.name")} required error={errors.name}>
            <Input {...register("name")} />
          </Field>
          <Field label={t("servers.hostname")} required error={errors.hostname}>
            <Input {...register("hostname")} />
          </Field>
          <Field label="FQDN" error={errors.fqdn}>
            <Input {...register("fqdn")} />
          </Field>
          <Field label={t("servers.description")} className="md:col-span-2" error={errors.description}>
            <Input {...register("description")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("servers.section.classification")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("servers.status")} error={errors.status}>
            <SelectInput {...register("status")} options={[...STATUS_OPTIONS]} />
          </Field>
          <Field label={t("servers.environment")} error={errors.environment}>
            <SelectInput {...register("environment")} options={[...ENV_OPTIONS]} allowBlank />
          </Field>
          <Field label={t("servers.criticality")} error={errors.businessCriticality}>
            <SelectInput {...register("businessCriticality")} options={[...CRIT_OPTIONS]} allowBlank />
          </Field>
          <Field label={t("servers.server_type")} error={errors.serverType}>
            <SelectInput {...register("serverType")} options={[...SERVER_TYPE_OPTIONS]} allowBlank />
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
          <Field label={t("servers.tags")} className="md:col-span-3">
            <Controller
              control={control}
              name="tags"
              render={({ field }) => (
                <TagInput
                  value={field.value ?? []}
                  onChange={field.onChange}
                  placeholder={t("servers.tags_placeholder")}
                />
              )}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("servers.section.network")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="IP Private" error={errors.ipPrivate}>
            <Input {...register("ipPrivate")} placeholder="10.0.0.1 or 10.0.0.0/24" />
          </Field>
          <Field label="IP Public" error={errors.ipPublic}>
            <Input {...register("ipPublic")} placeholder="x.x.x.x" />
          </Field>
          <Field label="MAC" error={errors.macAddress}>
            <Input {...register("macAddress")} placeholder="xx:xx:xx:xx:xx:xx" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("servers.section.hardware")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("servers.manufacturer")} error={errors.manufacturer}>
            <Input {...register("manufacturer")} />
          </Field>
          <Field label={t("servers.model")} error={errors.model}>
            <Input {...register("model")} />
          </Field>
          <Field label={t("servers.serial")} error={errors.serialNumber}>
            <Input {...register("serialNumber")} />
          </Field>
          <Field label="CPU cores" error={errors.cpuCores}>
            <Input type="number" min={1} {...register("cpuCores", { valueAsNumber: true })} />
          </Field>
          <Field label="RAM (GB)" error={errors.ramGb}>
            <Input type="number" min={1} {...register("ramGb", { valueAsNumber: true })} />
          </Field>
          <Field label="Disk (GB)" error={errors.diskTotalGb}>
            <Input type="number" min={1} {...register("diskTotalGb", { valueAsNumber: true })} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("servers.section.software")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="OS" error={errors.osName}>
            <Input {...register("osName")} />
          </Field>
          <Field label="OS Version" error={errors.osVersion}>
            <Input {...register("osVersion")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("servers.section.health_check")}</CardTitle>
          <p className="text-xs text-slate-500 mt-1">{t("servers.health_check.section_hint")}</p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="SSH port" error={errors.sshPort}>
            <Input
              type="number"
              min={1}
              max={65535}
              placeholder="22"
              {...register("sshPort", { valueAsNumber: true })}
            />
          </Field>
          <Field label={t("servers.health_check.ssh_username")} error={errors.sshUsername}>
            <Input placeholder="monitor" {...register("sshUsername")} />
          </Field>
          <Field label={t("servers.health_check.auth_method")} error={errors.sshAuthMethod}>
            <SelectInput {...register("sshAuthMethod")} options={[...SSH_AUTH_OPTIONS]} allowBlank />
          </Field>
          <Field label={t("servers.health_check.ssh_key_path")} error={errors.sshKeyPath}>
            <Input placeholder="/home/user/.ssh/id_rsa" {...register("sshKeyPath")} />
          </Field>
          <Field
            label={
              isEdit && existing?.hasSshPassword
                ? t("servers.health_check.password_overwrite")
                : t("servers.health_check.password")
            }
            error={errors.sshPassword}
            className="md:col-span-2"
          >
            <Input
              type="password"
              autoComplete="new-password"
              placeholder={
                isEdit && existing?.hasSshPassword
                  ? t("servers.health_check.password_placeholder_keep")
                  : t("servers.health_check.password_placeholder_new")
              }
              {...register("sshPassword")}
            />
          </Field>
        </CardContent>
      </Card>
    </form>
  );
}

function Field({
  label,
  required,
  children,
  className,
  error,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
  error?: FieldError;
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
