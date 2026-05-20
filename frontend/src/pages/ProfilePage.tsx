import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { MfaSection } from "@/components/profile/MfaSection";
import { useMyProfile } from "@/hooks/useProfile";
import { useAuth } from "@/lib/auth/AuthContext";

export function ProfilePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: profile } = useMyProfile();

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">{t("profile.title")}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile.account_info")}</CardTitle>
          <CardDescription>{t("profile.account_info_desc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label={t("auth.username")} value={user?.username} />
          <Row label="Email" value={user?.email} />
          <Row label={t("profile.roles")} value={user?.roles.join(", ")} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile.security")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <MfaSection enabled={profile?.mfaEnabled ?? false} />
          <div className="pt-4 border-t border-slate-100 flex gap-2">
            <Button onClick={() => navigate("/profile/change-password")}>
              {t("profile.change_password")}
            </Button>
            <Button variant="outline" onClick={() => navigate("/notifications/settings")}>
              {t("notifications.subscriptions_title")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | undefined }) {
  return (
    <div className="flex justify-between border-b border-slate-100 py-2 last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900">{value ?? "—"}</span>
    </div>
  );
}
