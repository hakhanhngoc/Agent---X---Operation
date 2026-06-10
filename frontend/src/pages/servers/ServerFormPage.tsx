import { forwardRef, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm, Controller, type FieldError } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AxiosError } from "axios";
import { Loader2, Download } from "lucide-react";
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
import { serverApi } from "@/lib/api/inventory";
import type { ApiError } from "@/lib/auth/types";
import type { CiServerBase, ServerProbeResult } from "@/types/inventory";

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
  environment: "PROD",                  // Mặc định Production
  businessCriticality: "CRITICAL",      // Mặc định CRITICAL — đa số server PROD đều mission-critical
  sshAuthMethod: "PASSWORD",            // Mặc định password — VM telco hiếm dùng SSH key
  tags: [],
};

// Map field từ ServerProbeResult (snake_case Python) sang ServerFormValues (camelCase).
// Chỉ điền vào form nếu giá trị form hiện tại EMPTY (không ghi đè điều user đã gõ).
const PROBE_TO_FORM: Array<{
  formKey: keyof ServerFormValues;
  probeKey: keyof ServerProbeResult;
}> = [
  { formKey: "hostname", probeKey: "hostname" },
  { formKey: "fqdn", probeKey: "fqdn" },
  { formKey: "osName", probeKey: "os_name" },
  { formKey: "osVersion", probeKey: "os_version" },
  { formKey: "cpuCores", probeKey: "cpu_cores" },
  { formKey: "ramGb", probeKey: "ram_gb" },
  { formKey: "diskTotalGb", probeKey: "disk_total_gb" },
  { formKey: "manufacturer", probeKey: "manufacturer" },
  { formKey: "model", probeKey: "model" },
  { formKey: "serialNumber", probeKey: "serial_number" },
  { formKey: "macAddress", probeKey: "mac_address" },
  { formKey: "ipPublic", probeKey: "ip_public" },
  { formKey: "serverType", probeKey: "server_type" },
];

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === "string" && v.trim() === "") return true;
  if (typeof v === "number" && Number.isNaN(v)) return true;
  return false;
}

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
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ServerFormValues>({
    resolver: zodResolver(serverFormSchema),
    defaultValues: DEFAULTS,
  });

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [probeWarnings, setProbeWarnings] = useState<string[]>([]);
  // Tên các field đã được auto-fill từ probe — dùng để highlight trên UI và clear
  // khi user sửa lại.
  const [autoFilled, setAutoFilled] = useState<Set<string>>(new Set());

  function clearHighlight(name: string) {
    setAutoFilled((prev) => {
      if (!prev.has(name)) return prev;
      const next = new Set(prev);
      next.delete(name);
      return next;
    });
  }

  // Wrap register: khi user gõ vào field từng được auto-fill → bỏ highlight.
  function registerH<K extends keyof ServerFormValues>(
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

  // Button "Lấy cấu hình tự động" — SSH vào server, fill các field còn trống.
  async function handleProbe() {
    const v = getValues();
    const ip = (v.ipPrivate ?? "").trim();
    const sshUsername = (v.sshUsername ?? "").trim();
    if (!ip || !sshUsername) {
      toast.warning(t("servers.probe.fetch_failed"), t("servers.probe.fetch_required_ip_user"));
      return;
    }
    const method = (v.sshAuthMethod ?? "PASSWORD") as "PASSWORD" | "SSH_KEY";
    const password = (v.sshPassword ?? "").trim();
    const keyPath = (v.sshKeyPath ?? "").trim();
    if (method === "PASSWORD" && !password) {
      toast.warning(t("servers.probe.fetch_failed"), t("servers.probe.fetch_required_secret"));
      return;
    }
    if (method === "SSH_KEY" && !keyPath) {
      toast.warning(t("servers.probe.fetch_failed"), t("servers.probe.fetch_required_secret"));
      return;
    }

    setProbing(true);
    setProbeWarnings([]);
    try {
      const probe = await serverApi.probe({
        ip,
        sshPort: v.sshPort ?? 22,
        sshUsername,
        sshAuthMethod: method,
        sshPassword: method === "PASSWORD" ? password : undefined,
        sshKeyPath: method === "SSH_KEY" ? keyPath : undefined,
      });

      // Fill các trường còn trống. shouldDirty=true để RHF biết form đã thay đổi
      // và validation re-run; shouldValidate=false để không spam error trước khi user save.
      let filled = 0;
      const filledKeys = new Set<string>();
      for (const { formKey, probeKey } of PROBE_TO_FORM) {
        const newValue = probe[probeKey] as ServerFormValues[typeof formKey] | undefined;
        if (isEmpty(newValue)) continue;
        const current = getValues(formKey);
        if (!isEmpty(current)) continue;
        setValue(formKey, newValue, { shouldDirty: true, shouldValidate: false });
        filledKeys.add(formKey as string);
        filled += 1;
      }

      // Derived fields (không có trong probe trực tiếp):
      // - Code = SV_<IP> (chuẩn naming nội bộ — IP là khóa định danh dễ tra)
      // - Name = hostname (nếu probe có hostname)
      // Chỉ điền nếu user chưa gõ — KHÔNG ghi đè giá trị đã nhập.
      if (isEmpty(getValues("code")) && ip) {
        // Code regex schema: ^[A-Z0-9-]+$ — chỉ chữ HOA + số + dấu gạch.
        // IP "27.72.104.167" → "27-72-104-167" → "SV-27-72-104-167".
        const codeFromIp = ip.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
        if (codeFromIp) {
          setValue("code", `SV-${codeFromIp}`, { shouldDirty: true, shouldValidate: true });
          filledKeys.add("code");
          filled += 1;
        }
      }
      if (isEmpty(getValues("name")) && !isEmpty(probe.hostname)) {
        setValue("name", probe.hostname as string, { shouldDirty: true });
        filledKeys.add("name");
        filled += 1;
      }

      setAutoFilled(filledKeys);

      setProbeWarnings(probe.warnings ?? []);

      const host = probe.hostname ?? ip;
      if (filled > 0) {
        toast.success(
          t("servers.probe.fetch_success", { host }),
          t("servers.probe.fetch_filled", { count: filled })
        );
      } else {
        toast.info(t("servers.probe.fetch_success", { host }), t("servers.probe.fetch_nothing_new"));
      }
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      toast.error(t("servers.probe.fetch_failed"), msg);
    } finally {
      setProbing(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full space-y-4" noValidate>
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

      {/* ====== SECTION 1: SSH + auto-fetch (button đặt CUỐI section theo flow user) ====== */}
      <Card>
        <CardHeader>
          <CardTitle>{t("servers.probe.section_title")}</CardTitle>
          <p className="text-xs text-slate-500 mt-1">{t("servers.probe.section_hint")}</p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field label={t("servers.probe.ip_label")} required error={errors.ipPrivate}>
            <Input {...register("ipPrivate")} placeholder="10.0.0.1" />
          </Field>
          <Field label="SSH port" error={errors.sshPort}>
            <Input
              type="number"
              min={1}
              max={65535}
              placeholder="22"
              {...register("sshPort", { valueAsNumber: true })}
            />
          </Field>
          <Field label={t("servers.health_check.ssh_username")} required error={errors.sshUsername}>
            <Input placeholder="root / monitor" {...register("sshUsername")} />
          </Field>
          <Field label={t("servers.health_check.auth_method")} error={errors.sshAuthMethod}>
            <SelectInput {...register("sshAuthMethod")} options={[...SSH_AUTH_OPTIONS]} allowBlank />
          </Field>
          <Field
            label={
              isEdit && existing?.hasSshPassword
                ? t("servers.health_check.password_overwrite")
                : t("servers.health_check.password")
            }
            error={errors.sshPassword}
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
          <Field label={t("servers.health_check.ssh_key_path")} error={errors.sshKeyPath}>
            <Input placeholder="/home/user/.ssh/id_rsa" {...register("sshKeyPath")} />
          </Field>

          {probeWarnings.length > 0 && (
            <Alert variant="warning" className="md:col-span-2 lg:col-span-3">
              <div className="font-medium mb-1">{t("servers.probe.warnings_title")}</div>
              <ul className="text-xs list-disc list-inside space-y-0.5">
                {probeWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Alert>
          )}

          {/* Button auto-fetch — đặt cuối section sau khi user đã điền xong IP + credential */}
          <div className="md:col-span-2 lg:col-span-3 flex justify-end pt-2 border-t border-slate-200">
            <Button type="button" onClick={handleProbe} disabled={probing}>
              {probing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t("servers.probe.fetching")}
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  {t("servers.probe.fetch_button")}
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ====== SECTION 2: Identity ====== */}
      <Card>
        <CardHeader><CardTitle>{t("servers.section.identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("servers.code")} required error={errors.code} highlighted={autoFilled.has("code")}>
            <Input disabled={isEdit} {...registerH("code")} />
          </Field>
          <Field label={t("servers.name")} required error={errors.name} highlighted={autoFilled.has("name")}>
            <Input {...registerH("name")} />
          </Field>
          <Field label={t("servers.hostname")} required error={errors.hostname} highlighted={autoFilled.has("hostname")}>
            <Input {...registerH("hostname")} />
          </Field>
          <Field label="FQDN" error={errors.fqdn} highlighted={autoFilled.has("fqdn")}>
            <Input {...registerH("fqdn")} />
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
          <Field label={t("servers.server_type")} error={errors.serverType} highlighted={autoFilled.has("serverType")}>
            <SelectInput {...registerH("serverType")} options={[...SERVER_TYPE_OPTIONS]} allowBlank />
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

      {/* ====== Mạng phụ (IP Public / MAC) — IP Private đã ở section đầu ====== */}
      <Card>
        <CardHeader><CardTitle>{t("servers.section.network")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="IP Public" error={errors.ipPublic} highlighted={autoFilled.has("ipPublic")}>
            <Input {...registerH("ipPublic")} placeholder="x.x.x.x" />
          </Field>
          <Field label="MAC" error={errors.macAddress} highlighted={autoFilled.has("macAddress")}>
            <Input {...registerH("macAddress")} placeholder="xx:xx:xx:xx:xx:xx" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("servers.section.hardware")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("servers.manufacturer")} error={errors.manufacturer} highlighted={autoFilled.has("manufacturer")}>
            <Input {...registerH("manufacturer")} />
          </Field>
          <Field label={t("servers.model")} error={errors.model} highlighted={autoFilled.has("model")}>
            <Input {...registerH("model")} />
          </Field>
          <Field label={t("servers.serial")} error={errors.serialNumber} highlighted={autoFilled.has("serialNumber")}>
            <Input {...registerH("serialNumber")} />
          </Field>
          <Field label="CPU cores" error={errors.cpuCores} highlighted={autoFilled.has("cpuCores")}>
            <Input type="number" min={1} {...registerH("cpuCores", { valueAsNumber: true })} />
          </Field>
          <Field label="RAM (GB)" error={errors.ramGb} highlighted={autoFilled.has("ramGb")}>
            <Input type="number" min={1} {...registerH("ramGb", { valueAsNumber: true })} />
          </Field>
          <Field label="Disk (GB)" error={errors.diskTotalGb} highlighted={autoFilled.has("diskTotalGb")}>
            <Input type="number" min={1} {...registerH("diskTotalGb", { valueAsNumber: true })} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("servers.section.software")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="OS" error={errors.osName} highlighted={autoFilled.has("osName")}>
            <Input {...registerH("osName")} />
          </Field>
          <Field label="OS Version" error={errors.osVersion} highlighted={autoFilled.has("osVersion")}>
            <Input {...registerH("osVersion")} />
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
  highlighted,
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
      {/* Wrapper bao quanh input/select để áp viền + nền emerald khi auto-fill.
          Class literal (không dùng descendant selector) → đảm bảo Tailwind JIT compile. */}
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
