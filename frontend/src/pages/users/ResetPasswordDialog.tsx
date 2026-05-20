import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Alert } from "@/components/ui/Alert";
import type { AdminResetPasswordRequest, UserDetail } from "@/lib/api/users";

interface Props {
  user: UserDetail;
  onClose: () => void;
  onSubmit: (req: AdminResetPasswordRequest) => Promise<void>;
}

export function ResetPasswordDialog({ user, onClose, onSubmit }: Props) {
  const { t } = useTranslation();
  const [pwd, setPwd] = useState("");
  const [force, setForce] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pwd.length < 10) {
      setError(t("profile.password_hint"));
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ newPassword: pwd, forcePasswordChange: force });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={submit}
        className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("users.reset_password")}</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="text-sm text-slate-600">
          {t("users.reset_password_for", { username: user.username })}
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="space-y-1">
          <Label>{t("profile.new_password")}</Label>
          <Input
            type="password"
            autoFocus
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            placeholder={t("profile.password_hint")}
          />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
          {t("users.force_password_change")}
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={submitting}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
