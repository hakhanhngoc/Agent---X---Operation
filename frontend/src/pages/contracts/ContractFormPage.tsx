import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Field, SelectInput } from "@/components/forms/FormFields";
import { UserSelect } from "@/components/ui/UserSelect";
import {
  contractSchema,
  CONTRACT_TYPE_OPTIONS,
  CONTRACT_STATUS_OPTIONS,
  type ContractFormValues,
} from "@/lib/validation/contract";
import {
  useContractDetail,
  useCreateContract,
  useUpdateContract,
} from "@/hooks/useContracts";
import type { ContractRequest } from "@/types/contract";

export function ContractFormPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const isEdit = id != null;
  const navigate = useNavigate();
  const toast = useToast();
  const { data: existing } = useContractDetail(isEdit ? Number(id) : undefined);
  const createMut = useCreateContract();
  const updateMut = useUpdateContract();

  const {
    register, handleSubmit, control, reset, formState: { errors, isSubmitting }
  } = useForm<ContractFormValues>({
    resolver: zodResolver(contractSchema),
    defaultValues: {
      code: "", title: "", vendor: "",
      contractType: "WARRANTY",
      startDate: "", endDate: "",
      autoRenew: false, renewalNoticeDays: 30,
      currency: "VND",
      status: "ACTIVE",
      linkedCiIds: [],
    },
  });

  useEffect(() => {
    if (existing) {
      reset({
        code: existing.code,
        title: existing.title,
        vendor: existing.vendor,
        vendorContact: existing.vendorContact ?? "",
        contractNo: existing.contractNo ?? "",
        contractType: existing.contractType,
        startDate: existing.startDate,
        endDate: existing.endDate,
        autoRenew: existing.autoRenew,
        renewalNoticeDays: existing.renewalNoticeDays,
        value: existing.value ?? undefined,
        currency: existing.currency,
        paymentTerms: existing.paymentTerms ?? "",
        attachmentUrl: existing.attachmentUrl ?? "",
        notes: existing.notes ?? "",
        ownerId: existing.ownerId ?? undefined,
        status: existing.status,
        linkedCiIds: existing.linkedCis.map(c => c.id),
      });
    }
  }, [existing, reset]);

  const onSubmit = async (values: ContractFormValues) => {
    const req: ContractRequest = {
      ...values,
      vendorContact: values.vendorContact || undefined,
      contractNo: values.contractNo || undefined,
      paymentTerms: values.paymentTerms || undefined,
      attachmentUrl: values.attachmentUrl || undefined,
      notes: values.notes || undefined,
    };
    try {
      if (isEdit) {
        await updateMut.mutateAsync({ id: Number(id), req });
        toast.success(t("contracts.updated"));
      } else {
        await createMut.mutateAsync(req);
        toast.success(t("contracts.created"));
      }
      navigate("/contracts");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? t("contracts.edit_title") : t("contracts.new_title")}
        </h1>
        <Button variant="outline" onClick={() => navigate("/contracts")}>
          <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
        </Button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 bg-white border border-slate-200 rounded-md p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Code" required error={errors.code}>
            <Input {...register("code")} disabled={isEdit} />
          </Field>
          <Field label="Vendor" required error={errors.vendor}>
            <Input {...register("vendor")} />
          </Field>
          <Field label={t("contracts.field_title")} required error={errors.title} className="col-span-2">
            <Input {...register("title")} />
          </Field>
          <Field label={t("contracts.field_type")} required error={errors.contractType}>
            <SelectInput {...register("contractType")} options={CONTRACT_TYPE_OPTIONS as unknown as readonly string[]} />
          </Field>
          <Field label={t("common.field.status")} error={errors.status}>
            <SelectInput {...register("status")} options={CONTRACT_STATUS_OPTIONS as unknown as readonly string[]} />
          </Field>
          <Field label={t("contracts.start_date")} required error={errors.startDate}>
            <Input type="date" {...register("startDate")} />
          </Field>
          <Field label={t("contracts.end_date")} required error={errors.endDate}>
            <Input type="date" {...register("endDate")} />
          </Field>
          <Field label={t("contracts.contract_no_label")} error={errors.contractNo}>
            <Input {...register("contractNo")} />
          </Field>
          <Field label="Vendor contact" error={errors.vendorContact}>
            <Input {...register("vendorContact")} />
          </Field>
          <Field label={t("contracts.value")} error={errors.value}>
            <Input type="number" step="0.01" {...register("value", { valueAsNumber: true })} />
          </Field>
          <Field label="Currency" error={errors.currency}>
            <Input {...register("currency")} />
          </Field>
          <Field label="Payment terms" error={errors.paymentTerms}>
            <Input {...register("paymentTerms")} placeholder="MONTHLY / ANNUAL / ONE_TIME" />
          </Field>
          <Field label="Renewal notice (days)" error={errors.renewalNoticeDays}>
            <Input type="number" {...register("renewalNoticeDays", { valueAsNumber: true })} />
          </Field>
          <Field label="Auto renew" className="col-span-2">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" {...register("autoRenew")} />
              {t("contracts.auto_renew_help")}
            </label>
          </Field>
          <Field label="Owner" className="col-span-2" error={errors.ownerId}>
            <Controller
              control={control}
              name="ownerId"
              render={({ field }) => (
                <UserSelect value={field.value ?? undefined} onChange={field.onChange} />
              )}
            />
          </Field>
          <Field label="Attachment URL" className="col-span-2" error={errors.attachmentUrl}>
            <Input {...register("attachmentUrl")} placeholder="https://..." />
          </Field>
          <Field label="Notes" className="col-span-2" error={errors.notes}>
            <textarea
              {...register("notes")}
              rows={3}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </Field>
        </div>

        {Object.keys(errors).length > 0 && (
          <Alert variant="destructive">{t("contracts.form_errors_hint")}</Alert>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate("/contracts")}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            <Save className="h-4 w-4 mr-1" />
            {t("common.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
