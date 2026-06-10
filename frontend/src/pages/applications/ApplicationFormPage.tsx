import { forwardRef, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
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
import type { CiApplicationBase, DiscoveredApp } from "@/types/inventory";
import { decodePrefill } from "@/lib/prefillPayload";
import { HealthCheckProfileSection } from "@/components/applications/HealthCheckProfileSection";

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
  environment: "PROD",
  businessCriticality: "CRITICAL",
  tags: [],
};

// Map discovered app kind → form's appType. WEB → WEB; mọi loại backend/service → MICROSERVICE.
const KIND_TO_APP_TYPE: Record<string, ApplicationFormValues["appType"]> = {
  WEB: "WEB",
  DATABASE: "MICROSERVICE",
  CACHE: "MICROSERVICE",
  MESSAGING: "MICROSERVICE",
  SEARCH: "MICROSERVICE",
  MIDDLEWARE: "MICROSERVICE",
  CONTAINER: "MICROSERVICE",
  MONITORING: "MICROSERVICE",
  DEVOPS: "MICROSERVICE",
  OTHER: undefined,
};

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === "string" && v.trim() === "") return true;
  if (typeof v === "number" && Number.isNaN(v)) return true;
  return false;
}

/** Payload prefill từ trang InventoryDiscoveryPage khi user bấm "Tạo mới" trên 1
 *  app phát hiện. prefillHost = IP/hostname server đã scan (Sprint B: dùng cho
 *  3-key match field host). */
interface PrefillState {
  prefillApp?: DiscoveredApp;
  prefillServerLabel?: string;
  prefillHost?: string;
}

export function ApplicationFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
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
    getValues,
    setValue,
    formState: { errors },
  } = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationFormSchema),
    defaultValues: DEFAULTS,
  });

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [autoFilled, setAutoFilled] = useState<Set<string>>(new Set());
  const prefillApplied = useRef(false);

  function clearHighlight(name: string) {
    setAutoFilled((prev) => {
      if (!prev.has(name)) return prev;
      const next = new Set(prev);
      next.delete(name);
      return next;
    });
  }

  function registerH<K extends keyof ApplicationFormValues>(
    name: K,
    opts?: Parameters<typeof register<K>>[1]
  ) {
    const reg = register(name, opts);
    return {
      ...reg,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        clearHighlight(name as string);
        return reg.onChange(e);
      },
    };
  }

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
        // Sprint B + V16 — deployment identity (4-key match)
        host: existing.host ?? undefined,
        port: existing.port,
        installPath: existing.installPath ?? undefined,
        containerName: existing.containerName ?? undefined,
        // V17 — health check
        healthCheckProfile: (existing.healthCheckProfile ?? undefined) as ApplicationFormValues["healthCheckProfile"],
        healthCheckConfig: existing.healthCheckConfig ?? undefined,
      });
    }
  }, [existing, isEdit, reset]);

  // Prefill từ Discovery page — chỉ chạy 1 lần khi mount form mode create.
  // Ưu tiên ?prefill=<b64> (mở tab mới), fallback location.state (legacy navigate cùng tab).
  useEffect(() => {
    if (isEdit || prefillApplied.current) return;

    const sp = new URLSearchParams(location.search);
    const encoded = sp.get("prefill");
    const fromQuery = decodePrefill<PrefillState>(encoded);
    const fromState = (location.state as PrefillState | null) ?? null;
    const state = fromQuery ?? fromState;
    const app = state?.prefillApp;
    if (!app) return;

    prefillApplied.current = true;
    fillFromApp(app, state?.prefillServerLabel ?? "", state?.prefillHost);
    // Xoá cả query param lẫn state để F5 không apply lại
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, location.search, location.state]);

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

  /** Pre-fill form từ 1 app phát hiện. Chỉ ghi vào ô còn trống — không overwrite.
   *  Sprint B: thêm hostHint (server IP) + lấy port/install_path từ app scan để
   *  prefill 3-key deployment identity. */
  function fillFromApp(app: DiscoveredApp, serverLabel: string, hostHint?: string) {
    const filled = new Set(autoFilled);
    const setIfEmpty = (key: keyof ApplicationFormValues, val: unknown, opts?: { validate?: boolean }) => {
      if (val === undefined || val === null) return;
      if (typeof val === "string" && val.trim() === "") return;
      if (!isEmpty(getValues(key))) return;
      setValue(key, val as ApplicationFormValues[typeof key], {
        shouldDirty: true,
        shouldValidate: opts?.validate ?? false,
      });
      filled.add(key as string);
    };

    setIfEmpty("appName", app.name);
    setIfEmpty("name", serverLabel
      ? `${app.name} @ ${serverLabel.split(" (")[0]}`
      : app.name);
    setIfEmpty("version", app.version);
    setIfEmpty("techStack", app.name);
    setIfEmpty("description", app.description ?? `Phát hiện từ server ${serverLabel}`);

    const appType = KIND_TO_APP_TYPE[app.kind];
    if (appType) setIfEmpty("appType", appType);

    // Code: APP-<appname>-<service> → uppercase, dashes
    const codeRaw = `APP-${app.name}-${app.service_name}`;
    const code = codeRaw.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
    setIfEmpty("code", code, { validate: true });

    // Sprint B + V16: prefill 4-key deployment identity từ scan.
    // host từ server đang scan (hostHint); port + install_path + container_name từ scan output.
    if (hostHint) setIfEmpty("host", hostHint);
    if (app.port != null) setIfEmpty("port", app.port);
    if (app.install_path) setIfEmpty("installPath", app.install_path);
    if (app.container_name) setIfEmpty("containerName", app.container_name);

    setAutoFilled(filled);
    toast.success(t("common.updated"), app.name);
  }

  return (
    <form onSubmit={onSubmit} className="w-full space-y-4" noValidate>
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
          <Field label={t("applications.code")} required error={errors.code} highlighted={autoFilled.has("code")}>
            <Input disabled={isEdit} {...registerH("code")} />
          </Field>
          <Field label={t("applications.name")} required error={errors.name} highlighted={autoFilled.has("name")}>
            <Input {...registerH("name")} />
          </Field>
          <Field label={t("applications.app_name")} required error={errors.appName} highlighted={autoFilled.has("appName")}>
            <Input {...registerH("appName")} />
          </Field>
          <Field label={t("applications.version")} error={errors.version} highlighted={autoFilled.has("version")}>
            <Input {...registerH("version")} />
          </Field>
          <Field label={t("servers.description")} className="md:col-span-2" error={errors.description} highlighted={autoFilled.has("description")}>
            <Input {...registerH("description")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("applications.section.tech")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("applications.app_type")} error={errors.appType} highlighted={autoFilled.has("appType")}>
            <SelectInput {...registerH("appType")} options={[...APP_TYPES]} allowBlank />
          </Field>
          <Field label="URL" error={errors.url}>
            <Input type="url" {...register("url")} placeholder="https://..." />
          </Field>
          <Field label={t("applications.tech_stack")} error={errors.techStack} highlighted={autoFilled.has("techStack")}>
            <Input {...registerH("techStack")} />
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

      {/* Sprint B + V16 — Deployment identity: 4-key match
          (Host + Port + Install path + Container name) phục vụ /inventory/discovery
          so khớp instance đã có trong CMDB. Container name chỉ set với Docker app. */}
      <Card>
        <CardHeader>
          <CardTitle>{t("applications.deployment.title")}</CardTitle>
          <p className="text-xs text-slate-500 mt-1">{t("applications.deployment.hint")}</p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("applications.deployment.host_label")} error={errors.host} highlighted={autoFilled.has("host")}>
            <Input placeholder={t("applications.deployment.host_placeholder")} {...registerH("host")} />
          </Field>
          <Field label={t("applications.deployment.port_label")} error={errors.port} highlighted={autoFilled.has("port")}>
            <Input
              type="number"
              min={1}
              max={65535}
              placeholder={t("applications.deployment.port_placeholder")}
              {...registerH("port", { valueAsNumber: true })}
            />
          </Field>
          <Field
            label={t("applications.deployment.container_name_label")}
            error={errors.containerName}
            highlighted={autoFilled.has("containerName")}
          >
            <Input placeholder={t("applications.deployment.container_name_placeholder")} {...registerH("containerName")} />
          </Field>
          <Field
            label={t("applications.deployment.install_path_label")}
            className="md:col-span-3"
            error={errors.installPath}
            highlighted={autoFilled.has("installPath")}
          >
            <Input placeholder={t("applications.deployment.install_path_placeholder")} {...registerH("installPath")} />
          </Field>
        </CardContent>
      </Card>

      {/* V17 — Health check profile (Application Agent probe) */}
      <HealthCheckProfileSection control={control} />
    </form>
  );
}

function Field({
  label, required, children, className, error, highlighted,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
  error?: FieldError;
  highlighted?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <Label className="flex items-center gap-2">
        <span>
          {label}
          {required && <span className="text-red-600 ml-0.5">*</span>}
        </span>
        {highlighted && (
          <span
            className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2 py-0.5 text-xs font-semibold text-white shadow-sm"
            title={t("inventory_discovery.auto_filled_from_server")}
          >
            {t("inventory_discovery.auto_filled_badge")}
          </span>
        )}
      </Label>
      <div
        className={
          highlighted
            ? "rounded-md ring-2 ring-emerald-400 ring-offset-1 ring-offset-emerald-50 bg-emerald-50 transition-shadow"
            : ""
        }
      >
        {children}
      </div>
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
