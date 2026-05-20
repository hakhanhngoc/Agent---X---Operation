import { useTranslation } from "react-i18next";
import { LogOut, User as UserIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth/AuthContext";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { NotificationBell } from "@/components/notifications/NotificationBell";

export function Header() {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const onLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="h-14 border-b border-slate-200 bg-white px-6 flex items-center justify-end gap-3">
      <LanguageSwitcher />
      <NotificationBell />
      <Link to="/profile" className="flex items-center gap-2 text-sm text-slate-700 hover:text-slate-900">
        <UserIcon className="h-4 w-4" />
        <span>{user?.username}</span>
      </Link>
      <Button variant="ghost" size="sm" onClick={onLogout}>
        <LogOut className="h-4 w-4 mr-1" />
        {t("auth.logout")}
      </Button>
    </header>
  );
}
