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
import { useCreateDatabase, useDatabaseDetail, useUpdateDatabase } from "@/hooks/useDatabases";
import { databaseFormSchema, type DatabaseFormValues } from "@/lib/validation/database";
import type { ApiError } from "@/lib/auth/types";
import type { CiDatabaseBase } from "@/types/inventory";

const ENV = ["PROD", "STAGING", "DEV", "TEST"] as const;
const STATUS = ["PLANNED", "PROCURED", "IN_USE", "MAINTENANCE", "RETIRED", "DISPOSED"] as const;
const CRIT = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const ENGINES = ["ORACLE", "MYSQL", "MARIADB", "POSTGRESQL", "SQLITE", "SQL_SERVER", "MONGODB", "REDIS"] as const;

const DB_TOPOLOGIES = [
  "oracle_standalone", "oracle_rac", "oracle_dataguard", "oracle_rac_dataguard",
  "pg_standalone", "pg_streaming_replication", "pg_patroni", "pg_citus",
  "mysql_standalone", "mysql_master_slave", "mysql_master_master",
  "mysql_group_replication", "mysql_innodb_cluster",
  "mariadb_standalone", "mariadb_master_slave", "mariadb_galera",
  "mariadb_maxscale_galera",
] as const;

const DEFAULTS: DatabaseFormValues = {
  code: "",
  name: "",
  dbName: "",
  engine: "POSTGRESQL",
  status: "PLANNED",
  tags: [],
};

export function DatabaseFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useDatabaseDetail(numericId);
  const create = useCreateDatabase();
  const update = useUpdateDatabase();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<DatabaseFormValues>({
    resolver: zodResolver(databaseFormSchema),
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

  return (
    <form onSubmit={onSubmit} className="max-w-4xl space-y-4" noValidate>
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

      <Card>
        <CardHeader><CardTitle>{t("servers.section.identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("databases.code")} required error={errors.code}>
            <Input disabled={isEdit} {...register("code")} />
          </Field>
          <Field label={t("databases.name")} required error={errors.name}>
            <Input {...register("name")} />
          </Field>
          <Field label={t("databases.db_name")} required error={errors.dbName}>
            <Input {...register("dbName")} />
          </Field>
          <Field label={t("databases.instance_name")} error={errors.instanceName}>
            <Input {...register("instanceName")} />
          </Field>
          <Field label={t("servers.description")} className="md:col-span-2" error={errors.description}>
            <Input {...register("description")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("databases.section.engine")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label={t("databases.engine")} required error={errors.engine}>
            <SelectInput {...register("engine")} options={[...ENGINES]} />
          </Field>
          <Field label={t("databases.engine_version")} error={errors.engineVersion}>
            <Input {...register("engineVersion")} />
          </Field>
          <Field label={t("databases.edition")} error={errors.edition}>
            <Input {...register("edition")} />
          </Field>
          <Field label="Host" error={errors.host}>
            <Input {...register("host")} />
          </Field>
          <Field label="Port" error={errors.port}>
            <Input type="number" min={1} max={65535} {...register("port", { valueAsNumber: true })} />
          </Field>
          <Field label={t("databases.deployment_model")} error={errors.deploymentModel}>
            <Input {...register("deploymentModel")} />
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

      <Card>
        <CardHeader>
          <CardTitle>Health Check Agent</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-xs text-slate-500">
            Cấu hình DB user read-only + topology để Database Health Check Agent kết nối.
            Mật khẩu được encrypt khi lưu, KHÔNG bao giờ trả ra qua API.
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Monitoring DB user (read-only)" error={errors.dbMonitoringUsername}>
              <Input {...register("dbMonitoringUsername")} placeholder="vd: monitoring" />
            </Field>
            <Field label="Monitoring DB password" error={errors.dbMonitoringPassword}>
              <Input
                type="password"
                {...register("dbMonitoringPassword")}
                placeholder={
                  isEdit && existing?.hasDbMonitoringPassword
                    ? "•••••• (đã có — để rỗng để giữ nguyên)"
                    : ""
                }
              />
            </Field>
            <Field label="Topology" error={errors.dbTopology}>
              <SelectInput
                {...register("dbTopology")}
                options={[...DB_TOPOLOGIES]}
                allowBlank
              />
            </Field>
            <Field label="Cluster name (group nhiều CI thành 1 cluster)" error={errors.dbClusterName}>
              <Input {...register("dbClusterName")} placeholder="vd: PROD-BILLING-RAC" />
            </Field>
            <Field label="Role in cluster" error={errors.dbRoleInCluster}>
              <Input {...register("dbRoleInCluster")} placeholder="vd: pg_primary, galera_node" />
            </Field>
            <Field label="Expected cluster size" error={errors.dbExpectedClusterSize}>
              <Input
                type="number"
                min={1}
                {...register("dbExpectedClusterSize", { valueAsNumber: true })}
                placeholder="vd: 3"
              />
            </Field>
          </div>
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
