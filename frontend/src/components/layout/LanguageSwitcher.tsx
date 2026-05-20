import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const toggle = () => {
    const next = i18n.language === "vi" ? "en" : "vi";
    i18n.changeLanguage(next);
    localStorage.setItem("agentx-locale", next);
  };
  return (
    <Button variant="ghost" size="sm" onClick={toggle}>
      {i18n.language === "vi" ? "EN" : "VI"}
    </Button>
  );
}
