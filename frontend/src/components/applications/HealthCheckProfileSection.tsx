import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Controller, type Control } from "react-hook-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Field, SelectInput } from "@/components/forms/FormFields";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { HEALTH_CHECK_PROFILES, type HealthCheckProfile } from "@/types/appAgent";
import type { ApplicationFormValues } from "@/lib/validation/application";

/**
 * Section "Health check" trong ApplicationForm.
 * - Dropdown chọn profile
 * - Render form per-profile (key/value editor cho config field common nhất)
 * - Raw JSON editor để power user override toàn bộ config
 */
export function HealthCheckProfileSection({
  control,
}: {
  control: Control<ApplicationFormValues>;
}) {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("applications.health_check.title")}</CardTitle>
        <p className="text-xs text-slate-500 mt-1">{t("applications.health_check.hint")}</p>
      </CardHeader>
      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Controller
          control={control}
          name="healthCheckProfile"
          render={({ field, fieldState }) => (
            <Field label={t("applications.health_check.profile_label")} error={fieldState.error}>
              <SelectInput
                value={field.value ?? ""}
                onChange={(e) =>
                  field.onChange((e.target.value || undefined) as HealthCheckProfile | undefined)
                }
                options={HEALTH_CHECK_PROFILES as unknown as string[]}
                allowBlank
              />
            </Field>
          )}
        />

        <Controller
          control={control}
          name="healthCheckConfig"
          render={({ field }) => {
            const profile =
              (control._formValues as Partial<ApplicationFormValues>).healthCheckProfile ??
              undefined;
            return (
              <div className="md:col-span-2">
                <ConfigEditor
                  profile={profile as HealthCheckProfile | undefined}
                  value={(field.value ?? {}) as Record<string, unknown>}
                  onChange={(next) => field.onChange(next)}
                />
              </div>
            );
          }}
        />
      </CardContent>
    </Card>
  );
}

/** Editor profile-aware: hiển thị field gợi ý + textarea raw JSON. */
function ConfigEditor({
  profile,
  value,
  onChange,
}: {
  profile: HealthCheckProfile | undefined;
  value: Record<string, unknown>;
  onChange: (v: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation();
  const [rawError, setRawError] = useState<string | null>(null);
  const rawText = useMemo(() => JSON.stringify(value ?? {}, null, 2), [value]);
  const [draftRaw, setDraftRaw] = useState<string>(rawText);

  // Cập nhật field 1 key đơn giản trong config (key/value pairs)
  function setKey(key: string, v: unknown) {
    const next = { ...(value ?? {}) };
    if (v === "" || v === undefined || v === null) {
      delete next[key];
    } else {
      next[key] = v;
    }
    onChange(next);
    setDraftRaw(JSON.stringify(next, null, 2));
  }

  function applyRaw(text: string) {
    setDraftRaw(text);
    try {
      const parsed = text.trim() ? JSON.parse(text) : {};
      if (typeof parsed !== "object" || Array.isArray(parsed) || parsed == null) {
        setRawError(t("applications.health_check.json_must_be_object"));
        return;
      }
      onChange(parsed);
      setRawError(null);
    } catch (e) {
      setRawError(e instanceof Error ? e.message : String(e));
    }
  }

  // Per-profile suggested fields
  const fields = SUGGESTED_FIELDS[profile ?? "GENERIC_HTTP"] ?? [];

  return (
    <div className="space-y-3">
      {fields.length > 0 && (
        <div>
          <Label className="text-xs">{t("applications.health_check.quick_fields")}</Label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-1">
            {fields.map((f) => (
              <div key={f.key} className="space-y-0.5">
                <Label htmlFor={`hc-${f.key}`} className="text-[11px] text-slate-600">
                  {f.label}{" "}
                  <span className="text-slate-400">
                    ({t("applications.health_check.optional")})
                  </span>
                </Label>
                <Input
                  id={`hc-${f.key}`}
                  type={f.type ?? "text"}
                  placeholder={f.placeholder}
                  value={
                    value && typeof value[f.key] !== "undefined" && value[f.key] !== null
                      ? String(value[f.key])
                      : ""
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    setKey(f.key, f.type === "number" ? (raw === "" ? "" : Number(raw)) : raw);
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between">
          <Label className="text-xs">{t("applications.health_check.raw_json_label")}</Label>
          <span className="text-[10px] text-slate-500">
            {t("applications.health_check.raw_json_hint")}
          </span>
        </div>
        <textarea
          rows={6}
          aria-label={t("applications.health_check.raw_json_label")}
          placeholder={"{}"}
          className="mt-1 w-full font-mono text-[11px] rounded-md border border-slate-300 px-2 py-1.5"
          value={draftRaw}
          onChange={(e) => applyRaw(e.target.value)}
          spellCheck={false}
        />
        {rawError && <div className="text-[11px] text-red-600 mt-1">{rawError}</div>}
      </div>
    </div>
  );
}

interface SuggestedField {
  key: string;
  label: string;
  placeholder?: string;
  type?: "text" | "number";
}

const SUGGESTED_FIELDS: Record<HealthCheckProfile, SuggestedField[]> = {
  GENERIC_HTTP: [],
  SPRING_BOOT_ACTUATOR: [
    { key: "actuator_path", label: "actuator_path", placeholder: "/actuator/health" },
    { key: "basic_auth_user", label: "basic_auth_user", placeholder: "monitor" },
    { key: "basic_auth_pass", label: "basic_auth_pass", placeholder: "•••" },
    { key: "info_path", label: "info_path", placeholder: "/actuator/info" },
  ],
  NODE_HEALTH_JSON: [
    { key: "health_path", label: "health_path", placeholder: "/health" },
  ],
  NGINX_STATUS: [
    { key: "status_path", label: "status_path", placeholder: "/nginx_status" },
    {
      key: "max_active_connections",
      label: "max_active_connections",
      placeholder: "5000",
      type: "number",
    },
  ],
  WEB_PAGE_ASSERT: [
    { key: "asset_path", label: "asset_path", placeholder: "/" },
    { key: "body_contains", label: "body_contains", placeholder: "MyApp" },
    { key: "body_regex", label: "body_regex", placeholder: "<title>.*App</title>" },
  ],
  REST_API_MULTI: [],
  TOMCAT_MANAGER: [
    { key: "manager_path", label: "manager_path", placeholder: "/manager/status?XML=true" },
    { key: "basic_auth_user", label: "basic_auth_user", placeholder: "admin" },
    { key: "basic_auth_pass", label: "basic_auth_pass", placeholder: "•••" },
    {
      key: "thread_busy_warn_pct",
      label: "thread_busy_warn_pct",
      placeholder: "80",
      type: "number",
    },
  ],
  PROMETHEUS_METRICS: [
    { key: "metrics_path", label: "metrics_path", placeholder: "/metrics" },
  ],
  REDIS_PING: [
    { key: "password", label: "password", placeholder: "•••" },
    { key: "max_used_memory_mb", label: "max_used_memory_mb", placeholder: "1024", type: "number" },
    {
      key: "max_connected_clients",
      label: "max_connected_clients",
      placeholder: "500",
      type: "number",
    },
  ],
  POSTGRES_PING: [
    { key: "user", label: "user", placeholder: "postgres" },
    { key: "password", label: "password", placeholder: "•••" },
    { key: "database", label: "database", placeholder: "postgres" },
    { key: "sslmode", label: "sslmode", placeholder: "disable | prefer | require" },
    {
      key: "max_connections_warn_pct",
      label: "max_connections_warn_pct",
      placeholder: "80",
      type: "number",
    },
  ],
  MYSQL_PING: [
    { key: "user", label: "user", placeholder: "root" },
    { key: "password", label: "password", placeholder: "•••" },
    { key: "database", label: "database", placeholder: "(optional)" },
    {
      key: "max_connections_warn_pct",
      label: "max_connections_warn_pct",
      placeholder: "80",
      type: "number",
    },
  ],
  SMTP_BANNER: [
    { key: "ehlo_hostname", label: "ehlo_hostname", placeholder: "agentx.local" },
    {
      key: "require_starttls",
      label: "require_starttls (true/false)",
      placeholder: "false",
    },
  ],
  MINIO_HEALTH: [
    {
      key: "check_cluster",
      label: "check_cluster (true/false)",
      placeholder: "true",
    },
    {
      key: "prometheus_path",
      label: "prometheus_path",
      placeholder: "/minio/v2/metrics/cluster",
    },
    { key: "prometheus_token", label: "prometheus_token", placeholder: "•••" },
  ],
  CADDY_ADMIN: [
    { key: "admin_host", label: "admin_host", placeholder: "127.0.0.1" },
    { key: "admin_port", label: "admin_port", placeholder: "2019", type: "number" },
    {
      key: "upstreams_path",
      label: "upstreams_path",
      placeholder: "/reverse_proxy/upstreams",
    },
    { key: "metrics_path", label: "metrics_path", placeholder: "/metrics" },
  ],
  TURN_STUN_BIND: [
    { key: "protocol", label: "protocol", placeholder: "udp | tcp" },
    { key: "probe_port", label: "probe_port", placeholder: "3478", type: "number" },
  ],
};
