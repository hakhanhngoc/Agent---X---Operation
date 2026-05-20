import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm, type FieldError } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AxiosError } from "axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { FormError } from "@/components/forms/FormError";
import {
  useCreateUser,
  useRoles,
  useUpdateUser,
  useUserDetail,
} from "@/hooks/useUsers";
import {
  userCreateSchema,
  userEditSchema,
  type UserCreateValues,
  type UserEditValues,
} from "@/lib/validation/user";
import type { ApiError } from "@/lib/auth/types";
import type { Role } from "@/lib/api/roles";

export function UserFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const isEdit = !!id;
  const numericId = id ? Number(id) : undefined;
  const { data: existing } = useUserDetail(numericId);
  const { data: roles } = useRoles();

  if (isEdit && !existing) {
    return <p className="text-sm text-slate-500">{t("common.loading")}</p>;
  }

  return isEdit
    ? <EditForm userId={numericId!} initial={existing!} roles={roles ?? []} />
    : <CreateForm roles={roles ?? []} />;
}

function CreateForm({ roles }: { roles: Role[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const createMut = useCreateUser();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<UserCreateValues>({
    resolver: zodResolver(userCreateSchema),
    defaultValues: {
      username: "",
      email: "",
      fullName: undefined,
      password: "",
      languagePref: "vi",
      roleCodes: [],
      forcePasswordChange: true,
    },
  });

  const selectedRoles = watch("roleCodes");

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const saved = await createMut.mutateAsync({
        username: values.username,
        email: values.email,
        fullName: values.fullName,
        password: values.password,
        languagePref: values.languagePref,
        roleCodes: values.roleCodes,
        forcePasswordChange: values.forcePasswordChange,
      });
      toast.success(t("common.created"), saved.username);
      navigate("/users");
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      setSubmitError(msg);
      toast.error(t("common.operation_failed"), msg);
    }
  });

  return (
    <form onSubmit={onSubmit} className="max-w-3xl space-y-4" noValidate>
      <PageHeader title={t("users.create")} loading={createMut.isPending} />
      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <Card>
        <CardHeader><CardTitle>{t("users.section_identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("users.username")} required error={errors.username}>
            <Input {...register("username")} autoComplete="off" />
          </Field>
          <Field label={t("users.email")} required error={errors.email}>
            <Input type="email" {...register("email")} autoComplete="off" />
          </Field>
          <Field label={t("users.full_name")} className="md:col-span-2" error={errors.fullName}>
            <Input {...register("fullName")} />
          </Field>
          <Field label={t("users.language_pref")} error={errors.languagePref}>
            <select
              {...register("languagePref")}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("users.section_password")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <Field label={t("profile.new_password")} required error={errors.password}>
            <Input type="password" {...register("password")} placeholder={t("profile.password_hint")} autoComplete="new-password" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...register("forcePasswordChange")} />
            {t("users.force_password_change")}
          </label>
        </CardContent>
      </Card>

      <RolesCard
        roles={roles}
        selected={selectedRoles}
        onToggle={(code) => {
          const next = selectedRoles.includes(code)
            ? selectedRoles.filter((r) => r !== code)
            : [...selectedRoles, code];
          setValue("roleCodes", next, { shouldValidate: true });
        }}
      />
    </form>
  );
}

function EditForm({
  userId,
  initial,
  roles,
}: {
  userId: number;
  initial: NonNullable<ReturnType<typeof useUserDetail>["data"]>;
  roles: Role[];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const updateMut = useUpdateUser();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<UserEditValues>({
    resolver: zodResolver(userEditSchema),
    defaultValues: {
      email: initial.email,
      fullName: initial.fullName ?? undefined,
      languagePref: initial.languagePref,
      roleCodes: [...initial.roles],
    },
  });

  const selectedRoles = watch("roleCodes");

  // Re-sync if initial changes (e.g. user navigates between edit pages without unmount)
  useEffect(() => {
    setValue("email", initial.email);
    setValue("fullName", initial.fullName ?? undefined);
    setValue("languagePref", initial.languagePref);
    setValue("roleCodes", [...initial.roles]);
  }, [initial, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const saved = await updateMut.mutateAsync({
        id: userId,
        req: {
          email: values.email,
          fullName: values.fullName,
          languagePref: values.languagePref,
          roleCodes: values.roleCodes,
        },
      });
      toast.success(t("common.updated"), saved.username);
      navigate("/users");
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      setSubmitError(msg);
      toast.error(t("common.operation_failed"), msg);
    }
  });

  return (
    <form onSubmit={onSubmit} className="max-w-3xl space-y-4" noValidate>
      <PageHeader title={t("users.edit")} loading={updateMut.isPending} />
      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <Card>
        <CardHeader><CardTitle>{t("users.section_identity")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t("users.username")}>
            <Input disabled value={initial.username} />
          </Field>
          <Field label={t("users.email")} required error={errors.email}>
            <Input type="email" {...register("email")} autoComplete="off" />
          </Field>
          <Field label={t("users.full_name")} className="md:col-span-2" error={errors.fullName}>
            <Input {...register("fullName")} />
          </Field>
          <Field label={t("users.language_pref")} error={errors.languagePref}>
            <select
              {...register("languagePref")}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </Field>
        </CardContent>
      </Card>

      <RolesCard
        roles={roles}
        selected={selectedRoles}
        onToggle={(code) => {
          const next = selectedRoles.includes(code)
            ? selectedRoles.filter((r) => r !== code)
            : [...selectedRoles, code];
          setValue("roleCodes", next, { shouldValidate: true });
        }}
      />
    </form>
  );
}

function PageHeader({ title, loading }: { title: string; loading: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="flex items-center justify-between">
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={() => navigate("/users")}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" disabled={loading}>{t("common.save")}</Button>
      </div>
    </div>
  );
}

function RolesCard({
  roles,
  selected,
  onToggle,
}: {
  roles: Role[];
  selected: string[];
  onToggle: (code: string) => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <Card>
      <CardHeader><CardTitle>{t("users.section_roles")}</CardTitle></CardHeader>
      <CardContent>
        {roles.length === 0 ? (
          <div className="text-sm text-slate-500">{t("common.loading")}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {roles.map((r) => {
              const checked = selected.includes(r.code);
              return (
                <label
                  key={r.code}
                  className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer ${
                    checked ? "border-slate-900 bg-slate-50" : "border-slate-200"
                  }`}
                >
                  <input type="checkbox" checked={checked} onChange={() => onToggle(r.code)} className="mt-1" />
                  <div className="flex-1">
                    <div className="font-medium text-sm">
                      {i18n.language === "vi" ? r.nameVi : r.nameEn}
                      <span className="ml-2 text-xs text-slate-400">{r.code}</span>
                    </div>
                    {r.description && (
                      <div className="text-xs text-slate-500 mt-0.5">{r.description}</div>
                    )}
                    <div className="text-xs text-slate-400 mt-1">
                      {r.permissions.length} {t("users.permissions_count")}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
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
