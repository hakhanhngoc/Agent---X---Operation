import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AxiosError } from "axios";
import { Check, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { FormError } from "@/components/forms/FormError";
import { authApi } from "@/lib/api/auth";
import { useAuth } from "@/lib/auth/AuthContext";
import {
  changePasswordSchema,
  evaluatePasswordStrength,
  type ChangePasswordValues,
} from "@/lib/validation/changePassword";
import type { ApiError } from "@/lib/auth/types";

export function ChangePasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { logout, user } = useAuth();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { oldPassword: "", newPassword: "", confirmPassword: "" },
  });

  const [submitError, setSubmitError] = useState<string | null>(null);
  const newPwd = watch("newPassword");
  const strength = evaluatePasswordStrength(newPwd ?? "");

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await authApi.changePassword(values.oldPassword, values.newPassword);
      toast.success(t("profile.change_password_done"), t("profile.change_password_done_desc"));
      // All sessions revoked — force re-login
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      const ax = err as AxiosError<ApiError>;
      const msg = ax.response?.data?.message ?? ax.message;
      setSubmitError(msg);
      toast.error(t("common.operation_failed"), msg);
    }
  });

  return (
    <div className="max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>{t("profile.change_password")}</CardTitle>
          {user?.mustChangePassword && (
            <CardDescription className="text-amber-700">
              {t("profile.must_change_password_notice")}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {submitError && <Alert variant="destructive" className="mb-4">{submitError}</Alert>}
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div className="space-y-1">
              <Label htmlFor="old">{t("profile.old_password")}</Label>
              <Input id="old" type="password" autoComplete="current-password" {...register("oldPassword")} />
              <FormError error={errors.oldPassword} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="new">{t("profile.new_password")}</Label>
              <Input id="new" type="password" autoComplete="new-password" {...register("newPassword")} />
              <StrengthMeter strength={strength} />
              <FormError error={errors.newPassword} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirm">{t("profile.confirm_password")}</Label>
              <Input id="confirm" type="password" autoComplete="new-password" {...register("confirmPassword")} />
              <FormError error={errors.confirmPassword} />
            </div>
            <Button type="submit" disabled={isSubmitting || strength.score < 5} className="w-full">
              {isSubmitting ? t("common.loading") : t("common.save")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function StrengthMeter({ strength }: { strength: ReturnType<typeof evaluatePasswordStrength> }) {
  const { t } = useTranslation();
  const bars = [0, 1, 2, 3, 4];
  const colors = ["bg-slate-200", "bg-red-500", "bg-orange-500", "bg-amber-500", "bg-emerald-500", "bg-emerald-600"];
  return (
    <div className="space-y-1.5 mt-1">
      <div className="grid grid-cols-5 gap-1">
        {bars.map((i) => (
          <div
            key={i}
            className={`h-1 rounded ${i < strength.score ? colors[strength.score] : "bg-slate-200"}`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
        <Requirement ok={strength.checks.length} label={t("profile.req_length")} />
        <Requirement ok={strength.checks.uppercase} label={t("profile.req_uppercase")} />
        <Requirement ok={strength.checks.lowercase} label={t("profile.req_lowercase")} />
        <Requirement ok={strength.checks.digit} label={t("profile.req_digit")} />
        <Requirement ok={strength.checks.special} label={t("profile.req_special")} />
      </ul>
    </div>
  );
}

function Requirement({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={`flex items-center gap-1 ${ok ? "text-emerald-700" : "text-slate-500"}`}>
      {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
      <span>{label}</span>
    </li>
  );
}
