import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AxiosError } from "axios";
import { ShieldCheck, ShieldOff, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { useBeginMfa, useConfirmMfa, useDisableMfa } from "@/hooks/useProfile";
import type { ApiError } from "@/lib/auth/types";

interface Props {
  enabled: boolean;
}

export function MfaSection({ enabled }: Props) {
  const { t } = useTranslation();
  const [enrolling, setEnrolling] = useState(false);
  const [disabling, setDisabling] = useState(false);

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {enabled ? (
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          ) : (
            <ShieldOff className="h-5 w-5 text-slate-400" />
          )}
          <div>
            <p className="text-sm font-medium text-slate-900">{t("profile.mfa")}</p>
            <p className="text-xs text-slate-500">
              {enabled ? t("profile.mfa_status_enabled") : t("profile.mfa_status_disabled")}
            </p>
          </div>
        </div>
        {enabled ? (
          <Button variant="outline" onClick={() => setDisabling(true)}>{t("profile.mfa_disable")}</Button>
        ) : (
          <Button onClick={() => setEnrolling(true)}>{t("profile.mfa_enable")}</Button>
        )}
      </div>

      {enrolling && <EnrollDialog onClose={() => setEnrolling(false)} />}
      {disabling && <DisableDialog onClose={() => setDisabling(false)} />}
    </>
  );
}

function EnrollDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const beginMut = useBeginMfa();
  const confirmMut = useConfirmMfa();

  const [enrollment, setEnrollment] = useState<{ secret: string; qrPngBase64: string } | null>(null);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Start enrollment exactly once on mount
  useEffect(() => {
    let alive = true;
    beginMut.mutateAsync()
      .then((data) => { if (alive) setEnrollment({ secret: data.secret, qrPngBase64: data.qrPngBase64 }); })
      .catch((err) => { if (alive) setError(extractErr(err)); });
    return () => { alive = false; };
    // beginMut is stable across renders for the lifetime of this dialog
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirm = async () => {
    setError(null);
    if (otp.length !== 6) return;
    try {
      await confirmMut.mutateAsync(otp);
      toast.success(t("profile.mfa_enabled_toast"));
      onClose();
    } catch (err) {
      setError(extractErr(err));
    }
  };

  return (
    <Modal onClose={onClose} title={t("profile.mfa_enable")}>
      {error && <Alert variant="destructive">{error}</Alert>}
      {!enrollment ? (
        <p className="text-sm text-slate-500">{t("common.loading")}</p>
      ) : (
        <>
          <p className="text-sm text-slate-700">{t("profile.mfa_scan_qr")}</p>
          <div className="flex justify-center bg-slate-50 rounded-lg py-4">
            <img
              src={`data:image/png;base64,${enrollment.qrPngBase64}`}
              alt="MFA QR"
              className="w-48 h-48"
            />
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">{t("profile.mfa_or_enter_secret")}</p>
            <code className="block px-3 py-2 bg-slate-100 rounded text-xs font-mono break-all">
              {enrollment.secret}
            </code>
          </div>
          <div className="space-y-1">
            <Label htmlFor="otp">{t("profile.mfa_enter_code")}</Label>
            <Input
              id="otp"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              autoFocus
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
            <Button onClick={confirm} disabled={otp.length !== 6 || confirmMut.isPending}>
              {t("auth.verify")}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

function DisableDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const disableMut = useDisableMfa();
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      await disableMut.mutateAsync({ password, otpCode: otp });
      toast.success(t("profile.mfa_disabled_toast"));
      onClose();
    } catch (err) {
      setError(extractErr(err));
    }
  };

  return (
    <Modal onClose={onClose} title={t("profile.mfa_disable")}>
      <p className="text-sm text-slate-700">{t("profile.mfa_disable_confirm")}</p>
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="space-y-1">
        <Label htmlFor="pwd">{t("profile.mfa_disable_password")}</Label>
        <Input id="pwd" type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="otp">{t("profile.mfa_enter_code")}</Label>
        <Input
          id="otp"
          inputMode="numeric"
          pattern="\d{6}"
          maxLength={6}
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
        />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
        <Button
          variant="destructive"
          onClick={submit}
          disabled={password.length < 1 || otp.length !== 6 || disableMut.isPending}
        >
          {t("profile.mfa_disable")}
        </Button>
      </div>
    </Modal>
  );
}

function Modal({
  title, onClose, children,
}: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function extractErr(err: unknown): string {
  if (err instanceof AxiosError) {
    return (err.response?.data as ApiError | undefined)?.message ?? err.message;
  }
  return err instanceof Error ? err.message : String(err);
}
