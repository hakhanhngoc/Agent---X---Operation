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
  useCreateSslCertificate,
  useSslCertificateDetail,
  useUpdateSslCertificate,
} from "@/hooks/useSslCertificates";
import { sslCertificateFormSchema, type SslCertificateFormValues } from "@/lib/validation/sslCertificate";
import type { ApiError } from "@/lib/auth/types";
import type { CiSslCertificateBase } from "@/types/inventory";

const KEY_ALGOS = ["RSA", "ECDSA", "Ed25519"] as const;

const DEFAULTS: SslCertificateFormValues = {
  code: "",
  name: "",
  commonName: "",
  validTo: "",
  status: "IN_USE",
  autoRenew: false,
  tags: [],
};

export function SslCertificateFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;

  const { data: existing } = useSslCertificateDetail(numericId);
  const create = useCreateSslCertificate();
  const update = useUpdateSslCertificate();

  const {
    register, handleSubmit, control, reset,
    formState: { errors },
  } = useForm<SslCertificateFormValues>({
    resolver: zodResolver(sslCertificateFormSchema),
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
        commonName: existing.commonName,
        san: existing.san ?? undefined,
        sanCount: existing.sanCount,
        issuer: existing.issuer ?? undefined,
        serialNumber: existing.serialNumber ?? undefined,
        fingerprintSha256: existing.fingerprintSha256 ?? undefined,
        validFrom: existing.validFrom ?? undefined,
        validTo: existing.validTo,
        keyAlgorithm: existing.keyAlgorithm ?? undefined,
        keySize: existing.keySize,
        signatureAlgorithm: existing.signatureAlgorithm ?? undefined,
        certChainUrl: existing.certChainUrl ?? undefined,
        autoRenew: existing.autoRenew ?? false,
        renewalProvider: existing.renewalProvider ?? undefined,
      });
    }
  }, [existing, isEdit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const payload = values as CiSslCertificateBase;
      if (isEdit && numericId) {
        const saved = await update.mutateAsync({ id: numericId, req: payload });
        toast.success(t("common.updated"), saved.code);
        navigate(`/inventory/ssl-certificates/${numericId}`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(t("common.created"), saved.code);
        navigate(`/inventory/ssl-certificates/${saved.id}`);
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
        <h1 className="text-2xl font-bold text-slate-900">{isEdit ? t("ssl_certificates.edit_btn") : t("ssl_certificates.create_btn")}</h1>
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
          <Field label="Common Name (CN)" required error={errors.commonName}>
            <Input {...register("commonName")} placeholder="*.fpt.com.vn" />
          </Field>
          <Field label="Issuer" error={errors.issuer}><Input {...register("issuer")} /></Field>
          <Field label="SAN (comma-separated)" className="md:col-span-2" error={errors.san}>
            <Input {...register("san")} placeholder="alt1.com, alt2.com" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("ssl_certificates.section.cert_info")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="Valid from" error={errors.validFrom}><Input type="date" {...register("validFrom")} /></Field>
          <Field label="Valid to" required error={errors.validTo}><Input type="date" {...register("validTo")} /></Field>
          <Field label="Serial number" error={errors.serialNumber}><Input {...register("serialNumber")} /></Field>
          <Field label="Fingerprint SHA-256" className="md:col-span-2" error={errors.fingerprintSha256}>
            <Input {...register("fingerprintSha256")} placeholder="64 hex chars" />
          </Field>
          <Field label="Key algorithm" error={errors.keyAlgorithm}>
            <SelectInput {...register("keyAlgorithm")} options={KEY_ALGOS} allowBlank />
          </Field>
          <Field label="Key size" error={errors.keySize}>
            <Input type="number" {...register("keySize", { valueAsNumber: true })} placeholder="2048" />
          </Field>
          <Field label="Signature algorithm" error={errors.signatureAlgorithm}>
            <Input {...register("signatureAlgorithm")} placeholder="SHA256withRSA" />
          </Field>
          <Field label="Cert chain URL" error={errors.certChainUrl}>
            <Input {...register("certChainUrl")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("ssl_certificates.section.renewal_classification")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="Auto-renew">
            <label className="flex items-center gap-2 mt-2">
              <input type="checkbox" {...register("autoRenew")} className="rounded" />
              <span className="text-sm">{t("ssl_certificates.auto_renew")}</span>
            </label>
          </Field>
          <Field label="Renewal provider" error={errors.renewalProvider}>
            <Input {...register("renewalProvider")} placeholder="Let's Encrypt, DigiCert..." />
          </Field>
          <Field label="Vendor" error={errors.vendor}><Input {...register("vendor")} /></Field>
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
