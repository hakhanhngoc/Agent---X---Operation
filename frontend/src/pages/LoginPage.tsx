import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff } from "lucide-react";
import { AxiosError } from "axios";
import { useAuth } from "@/lib/auth/AuthContext";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import type { ApiError } from "@/lib/auth/types";

type Step = "credentials" | "mfa";

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { login, verifyMfa, isLoading } = useAuth();

  const [step, setStep] = useState<Step>("credentials");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSubmitCredentials = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const resp = await login(username, password);
      if (resp.status === "MFA_REQUIRED" && resp.mfaChallengeToken) {
        setChallengeToken(resp.mfaChallengeToken);
        setStep("mfa");
      } else {
        navigate("/", { replace: true });
      }
    } catch (err) {
      setError(extractError(err));
    }
  };

  const onSubmitMfa = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const resp = await verifyMfa(challengeToken, otpCode);
      if (resp.status === "AUTHENTICATED") {
        navigate("/", { replace: true });
      }
    } catch (err) {
      setError(extractError(err));
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="absolute top-4 right-4">
        <LanguageSwitcher />
      </div>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t("app.title")}</CardTitle>
          <CardDescription>
            {step === "credentials" ? t("auth.login_subtitle") : t("auth.mfa_subtitle")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && <Alert variant="destructive" className="mb-4">{error}</Alert>}

          {step === "credentials" ? (
            <form onSubmit={onSubmitCredentials} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">{t("auth.username")}</Label>
                <Input
                  id="username"
                  autoComplete="username"
                  autoFocus
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{t("auth.password")}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? t("auth.hide_password") : t("auth.show_password")}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t("common.loading") : t("auth.login")}
              </Button>
            </form>
          ) : (
            <form onSubmit={onSubmitMfa} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="otp">{t("auth.mfa_code")}</Label>
                <Input
                  id="otp"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  autoFocus
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                />
              </div>
              <Button type="submit" className="w-full" disabled={isLoading || otpCode.length !== 6}>
                {isLoading ? t("common.loading") : t("auth.verify")}
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => setStep("credentials")}>
                {t("common.cancel")}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function extractError(err: unknown): string {
  if (err instanceof AxiosError) {
    const data = err.response?.data as ApiError | undefined;
    if (data?.message) return data.message;
    return err.message;
  }
  return String(err);
}
