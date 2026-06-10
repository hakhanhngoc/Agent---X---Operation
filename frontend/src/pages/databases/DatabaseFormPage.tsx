import { forwardRef, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm, Controller, type FieldError } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AxiosError } from "axios";
import { Download, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Alert } from "@/components/ui/Alert";
import { TagInput } from "@/components/ui/TagInput";
import { UserSelect } from "@/components/ui/UserSelect";
import { useToast } from "@/components/ui/Toaster";
import { FormError } from "@/components/forms/FormError";
import { useCreateDatabase, useDatabaseDetail, useUpdateDatabase } from "@/hooks/useDatabases";
import { databaseApi } from "@/lib/api/databases";
import { databaseFormSchema, type DatabaseFormValues } from "@/lib/validation/database";
import type { ApiError } from "@/lib/auth/types";
import type { CiDatabaseBase, DatabaseProbeResult, DiscoveredApp } from "@/types/inventory";
import { decodePrefill } from "@/lib/prefillPayload";

const ENV = ["PROD", "STAGING", "DEV", "TEST"] as const;
const STATUS = ["PLANNED", "PROCURED", "IN_USE", "MAINTENANCE", "RETIRED", "DISPOSED"] as const;
const CRIT = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const ENGINES = ["ORACLE", "MYSQL", "MARIADB", "POSTGRESQL", "SQLITE", "SQL_SERVER", "MONGODB", "REDIS"] as const;
type EngineProbeable = "POSTGRESQL" | "MYSQL" | "MARIADB" | "ORACLE";

const DB_TOPOLOGIES = [
  "oracle_standalone", "oracle_rac", "oracle_dataguard", "oracle_rac_dataguard",
  "pg_standalone", "pg_streaming_replication", "pg_patroni", "pg_citus",
  "mysql_standalone", "mysql_master_slave", "mysql_master_master",
  "mysql_group_replication", "mysql_innodb_cluster",
  "mariadb_standalone", "mariadb_master_slave", "mariadb_galera",
  "mariadb_maxscale_galera",
] as const;

const DEFAULT_PORT_BY_ENGINE: Record<string, number> = {
  POSTGRESQL: 5432,
  MYSQL: 3306,
  MARIADB: 3306,
  ORACLE: 1521,
  SQL_SERVER: 1433,
  MONGODB: 27017,
  REDIS: 6379,
};

const DEFAULTS: DatabaseFormValues = {
  code: "",
  name: "",
  dbName: "",
  engine: "POSTGRESQL",
  status: "PLANNED",
  environment: "PROD",                  // Mặc định Production
  businessCriticality: "CRITICAL",      // Mặc định CRITICAL
  port: 5432,                            // Mặc định = port của POSTGRESQL
  tags: [],
};

/** Map tên service phát hiện được (DiscoveredApp.name) → engine enum của form.
 *  Match theo substring lowercase. Thứ tự quan trọng — MARIADB phải đứng trước MYSQL,
 *  SQL_SERVER phải đứng trước MYSQL/POSTGRESQL để tránh false-match. */
const NAME_TO_ENGINE: Array<{ pattern: RegExp; engine: typeof ENGINES[number] }> = [
  { pattern: /mariadb/i,            engine: "MARIADB" },
  { pattern: /\b(?:mssql|sql\s*server|sqlserver)\b/i, engine: "SQL_SERVER" },
  { pattern: /postgres|postgresql/i, engine: "POSTGRESQL" },
  { pattern: /\bmysql\b/i,          engine: "MYSQL" },
  { pattern: /oracle/i,             engine: "ORACLE" },
  { pattern: /mongo/i,              engine: "MONGODB" },
  { pattern: /redis/i,              engine: "REDIS" },
  { pattern: /sqlite/i,             engine: "SQLITE" },
];

/** Payload prefill từ trang InventoryDiscoveryPage khi user bấm "Tạo mới" trên 1
 *  app phát hiện thuộc kind=DATABASE. */
interface PrefillState {
  prefillApp?: DiscoveredApp;
  prefillServerLabel?: string;
  prefillHost?: string;
}

// Map field từ DatabaseProbeResult (snake_case Python) → DatabaseFormValues (camelCase).
// Chỉ điền vào form nếu giá trị form hiện tại EMPTY (không ghi đè điều user đã gõ).
const PROBE_TO_FORM: Array<{
  formKey: keyof DatabaseFormValues;
  probeKey: keyof DatabaseProbeResult;
}> = [
  { formKey: "engineVersion", probeKey: "engine_version" },
  { formKey: "edition", probeKey: "edition" },
  { formKey: "dbName", probeKey: "db_name" },
  { formKey: "instanceName", probeKey: "instance_name" },
  { formKey: "dbTopology", probeKey: "topology_hint" },
  { formKey: "dbRoleInCluster", probeKey: "cluster_role" },
];

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === "string" && v.trim() === "") return true;
  if (typeof v === "number" && Number.isNaN(v)) return true;
  return false;
}

export function DatabaseFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;
  const prefillApplied = useRef(false);

  const { data: existing } = useDatabaseDetail(numericId);
  const create = useCreateDatabase();
  const update = useUpdateDatabase();

  const {
    register,
    handleSubmit,
    control,
    reset,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<DatabaseFormValues>({
    resolver: zodResolver(databaseFormSchema),
    defaultValues: DEFAULTS,
  });

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [probeWarnings, setProbeWarnings] = useState<string[]>([]);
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
  function registerH<K extends keyof DatabaseFormValues>(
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

  /** Pre-fill form từ 1 app phát hiện (kind=DATABASE) từ trang InventoryDiscoveryPage.
   *  Chỉ ghi vào ô còn trống — không overwrite. */
  function fillFromApp(app: DiscoveredApp, serverLabel: string, hostHint?: string) {
    const filled = new Set(autoFilled);
    const setIfEmpty = (
      key: keyof DatabaseFormValues,
      val: unknown,
      opts?: { validate?: boolean }
    ) => {
      if (val === undefined || val === null) return;
      if (typeof val === "string" && val.trim() === "") return;
      if (!isEmpty(getValues(key))) return;
      setValue(key, val as DatabaseFormValues[typeof key], {
        shouldDirty: true,
        shouldValidate: opts?.validate ?? false,
      });
      filled.add(key as string);
    };

    // Engine: detect từ app.name (service_name fallback) qua NAME_TO_ENGINE
    const haystack = `${app.name} ${app.service_name}`;
    const detected = NAME_TO_ENGINE.find((m) => m.pattern.test(haystack));
    if (detected) {
      setIfEmpty("engine", detected.engine);
      setIfEmpty("port", DEFAULT_PORT_BY_ENGINE[detected.engine]);
    }
    setIfEmpty("engineVersion", app.version);
    setIfEmpty("description", app.description ?? `Phát hiện từ server ${serverLabel}`);

    // Name: "{engine} @ {server name}" (chỉ lấy phần name, bỏ hostname)
    const friendlyServer = serverLabel ? serverLabel.split(" (")[0] : "";
    setIfEmpty("name", friendlyServer ? `${app.name} @ ${friendlyServer}` : app.name);

    // Host: lấy từ server đã scan nếu InventoryDiscoveryPage truyền sang
    if (hostHint) setIfEmpty("host", hostHint);

    // Code: DB-<engine>-<service_name> → uppercase, dashes (giống pattern App)
    const codeRaw = `DB-${detected?.engine ?? app.name}-${app.service_name}`;
    const code = codeRaw.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
    setIfEmpty("code", code, { validate: true });

    setAutoFilled(filled);
    toast.success(t("common.updated"), app.name);
  }

  // Apply prefill khi mount (create mode + có prefill từ ?prefill=<b64> hoặc location.state).
  // Ưu tiên query param (mở từ tab khác), fallback state (legacy/same-tab navigate).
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
        dbName: existing.dbName,
        instanceName: existing.instanceName ?? undefined,
        engine: existing.engine,
        engineVersion: existing.engineVersion ?? undefined,
        edition: existing.edition ?? undefined,
        host: existing.host ?? undefined,
        port: existing.port,
        deploymentModel: existing.deploymentModel ?? undefined,
        backupSchedule: existing.backupSchedule ?? undefined,
        rpoMinutes: existing.rpoMinutes,
        rtoMinutes: existing.rtoMinutes,
        dbMonitoringUsername: existing.dbMonitoringUsername ?? undefined,
        dbMonitoringPassword: "",
        dbTopology: existing.dbTopology ?? undefined,
        dbClusterName: existing.dbClusterName ?? undefined,
        dbRoleInCluster: existing.dbRoleInCluster ?? undefined,
        dbExpectedClusterSize: existing.dbExpectedClusterSize,
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const payload = values as CiDatabaseBase;
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/inventory/databases/${numericId}`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/inventory/databases/${saved.id}`);
      }
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      setSubmitError(msg);
      toast.error(t("common.operation_failed"), msg);
    }
  });

  async function handleProbe() {
    const v = getValues();
    const engine = (v.engine ?? "POSTGRESQL").toUpperCase() as EngineProbeable;
    if (!["POSTGRESQL", "MYSQL", "MARIADB", "ORACLE"].includes(engine)) {
      toast.warning(
        t("databases.probe.fetch_failed"),
        `Probe chưa support engine "${engine}" (chỉ Postgres/MySQL/MariaDB/Oracle).`
      );
      return;
    }
    const host = (v.host ?? "").trim();
    const username = (v.dbMonitoringUsername ?? "").trim();
    const password = (v.dbMonitoringPassword ?? "").trim();
    if (!host || !username || !password) {
      toast.warning(t("databases.probe.fetch_failed"), t("databases.probe.fetch_required"));
      return;
    }

    setProbing(true);
    setProbeWarnings([]);
    try {
      const probe = await databaseApi.probe({
        engine,
        host,
        port: v.port ?? DEFAULT_PORT_BY_ENGINE[engine],
        database: (v.dbName ?? "").trim() || undefined,
        username,
        password,
      });

      let filled = 0;
      const filledKeys = new Set<string>();
      for (const { formKey, probeKey } of PROBE_TO_FORM) {
        const newValue = probe[probeKey] as DatabaseFormValues[typeof formKey] | undefined;
        if (isEmpty(newValue)) continue;
        const current = getValues(formKey);
        if (!isEmpty(current)) continue;
        setValue(formKey, newValue, { shouldDirty: true, shouldValidate: false });
        filledKeys.add(formKey as string);
        filled += 1;
      }

      // Derived: Code = DB-<HOST>-<PORT> (chuẩn naming nội bộ).
      if (isEmpty(getValues("code")) && host) {
        const hostPart = host.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
        const port = v.port ?? DEFAULT_PORT_BY_ENGINE[engine];
        const codeNew = port ? `DB-${hostPart}-${port}` : `DB-${hostPart}`;
        if (codeNew && codeNew !== "DB-") {
          setValue("code", codeNew, { shouldDirty: true, shouldValidate: true });
          filledKeys.add("code");
          filled += 1;
        }
      }
      // Derived: Name = "<engine> @ <db>" hoặc host nếu thiếu db
      if (isEmpty(getValues("name"))) {
        const nm = probe.db_name
          ? `${engine} @ ${probe.db_name}`
          : `${engine} @ ${host}`;
        setValue("name", nm, { shouldDirty: true });
        filledKeys.add("name");
        filled += 1;
      }

      setAutoFilled(filledKeys);
      setProbeWarnings(probe.warnings ?? []);

      const hostLabel = probe.db_name ? `${host}/${probe.db_name}` : host;
      if (filled > 0) {
        toast.success(
          t("databases.probe.fetch_success", { host: hostLabel }),
          t("databases.probe.fetch_filled", { count: filled })
        );
      } else {
        toast.info(
          t("databases.probe.fetch_success", { host: hostLabel }),
          t("databases.probe.fetch_nothing_new")
        );
      }
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      toast.error(t("databases.probe.fetch_failed"), msg);
    } finally {
      setProbing(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full space-y-4" noValidate>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("databases.edit") : t("databases.create")}
        </h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>{t("common.save")}</Button>
        </div>
      </div>

      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      {/* ====== SECTION 1: Connection + auto-fetch (cuối có button) ====== */}
      <Card>
        <CardHeader>
          <CardTitle>{t("databases.probe.section_title")}</CardTitle>
          <p className="text-xs text-slate-500 mt-1">{t("databases.probe.section_hint")}</p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field label={t("databases.engine")} required error={errors.engine}>
            <SelectInput {...register("engine")} options={[...ENGINES]} />
          </Field>
          <Field label="Host" required error={errors.host}>
            <Input {...register("host")} placeholder="10.0.0.10" />
          </Field>
          <Field label="Port" error={errors.port}>
            <Input
              type="number"
              min={1}
              max={65535}
              placeholder="5432"
              {...register("port", { valueAsNumber: true })}
            />
          </Field>
          <Field label={t("databases.db_name")} error={errors.dbName} highlighted={autoFilled.has("dbName")}>
            <Input {...registerH("dbName")} placeholder="postgres / mysql" />
          </Field>
          <Field label="Monitoring DB user (read-only)" error={errors.dbMonitoringUsername}>
            <Input {...register("dbMonitoringUsername")} placeholder="vd: monitoring" />
          </Field>
          <Field label="Monitoring DB password" error={errors.dbMonitoringPassword}>
            <Input
              type="password"
              autoComplete="new-password"
              {...register("dbMonitoringPassword")}
              placeholder={
                isEdit && existing?.hasDbMonitoringPassword
                  ? t("databases.password_placeholder_kept")
                  : ""
              }
            />
          </Field>

          {probeWarnings.length > 0 && (
            <Alert variant="warning" className="md:col-span-2 lg:col-span-3">
              <div className="font-medium mb-1">{t("databases.probe.warnings_title")}</div>
              <ul className="text-xs list-disc list-inside space-y-0.5">
                {probeWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Alert>
          )}

          <div className="md:col-span-2 lg:col-span-3 flex justify-end pt-2 border-t border-slate-200">
            <Button type="button" onClick={handleProbe} disabled={probing}>
              {probing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t("databases.probe.fetching")}
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  {t("databases.probe.fetch_button")}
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
          <Field label={t("databases.code")} required error={errors.code} highlighted={autoFilled.has("code")}>
            <Input disabled={isEdit} {...registerH("code")} />
          </Field>
          <Field label={t("databases.name")} required error={errors.name} highlighted={autoFilled.has("name")}>
            <Input {...registerH("name")} />
          </Field>
          <Field label={t("databases.instance_name")} error={errors.instanceName} highlighted={autoFilled.has("instanceName")}>
            <Input {...registerH("instanceName")} />
          </Field>
          <Field label={t("servers.description")} className="md:col-span-2" error={errors.description}>
            <Input {...register("description")} />
          </Field>
        </CardContent>
      </Card>

      {/* ====== SECTION 3: Engine details ====== */}
      <Card>
        <CardHeader><CardTitle>{t("databases.section.engine")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("databases.engine_version")} error={errors.engineVersion} highlighted={autoFilled.has("engineVersion")}>
            <Input {...registerH("engineVersion")} />
          </Field>
          <Field label={t("databases.edition")} error={errors.edition} highlighted={autoFilled.has("edition")}>
            <Input {...registerH("edition")} />
          </Field>
          <Field label={t("databases.deployment_model")} error={errors.deploymentModel}>
            <Input {...register("deploymentModel")} />
          </Field>
        </CardContent>
      </Card>

      {/* ====== SECTION 4: Classification ====== */}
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

      {/* ====== SECTION 5: Backup ====== */}
      <Card>
        <CardHeader><CardTitle>{t("databases.section.backup")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("databases.backup_schedule")} error={errors.backupSchedule}>
            <Input {...register("backupSchedule")} />
          </Field>
          <Field label="RPO (min)" error={errors.rpoMinutes}>
            <Input type="number" min={0} {...register("rpoMinutes", { valueAsNumber: true })} />
          </Field>
          <Field label="RTO (min)" error={errors.rtoMinutes}>
            <Input type="number" min={0} {...register("rtoMinutes", { valueAsNumber: true })} />
          </Field>
        </CardContent>
      </Card>

      {/* ====== SECTION 6: Cluster topology ====== */}
      <Card>
        <CardHeader>
          <CardTitle>Cluster Topology</CardTitle>
          <p className="text-xs text-slate-500 mt-1">
            Topology + role được probe gợi ý từ replication state — vẫn nên review tay.
          </p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Topology" error={errors.dbTopology} highlighted={autoFilled.has("dbTopology")}>
            <SelectInput {...registerH("dbTopology")} options={[...DB_TOPOLOGIES]} allowBlank />
          </Field>
          <Field label={t("databases.cluster_name_label")} error={errors.dbClusterName}>
            <Input {...register("dbClusterName")} placeholder="vd: PROD-BILLING-RAC" />
          </Field>
          <Field label="Role in cluster" error={errors.dbRoleInCluster} highlighted={autoFilled.has("dbRoleInCluster")}>
            <Input {...registerH("dbRoleInCluster")} placeholder="vd: pg_primary, galera_node" />
          </Field>
          <Field label="Expected cluster size" error={errors.dbExpectedClusterSize}>
            <Input
              type="number"
              min={1}
              {...register("dbExpectedClusterSize", { valueAsNumber: true })}
              placeholder="vd: 3"
            />
          </Field>
        </CardContent>
      </Card>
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
            title={t("inventory_discovery.auto_filled_from_db")}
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
