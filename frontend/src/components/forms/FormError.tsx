import { useTranslation } from "react-i18next";
import type { FieldError } from "react-hook-form";

interface Props {
  error?: FieldError;
}

export function FormError({ error }: Props) {
  const { t } = useTranslation();
  if (!error) return null;
  const message = error.message ?? "validation.required";
  return <p className="text-xs text-red-600 mt-1">{t(message)}</p>;
}
