import { useTranslation } from "react-i18next";

export function PlaceholderPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">{t(titleKey)}</h1>
      <p className="text-sm text-slate-500">{t("common.not_implemented")}</p>
    </div>
  );
}
