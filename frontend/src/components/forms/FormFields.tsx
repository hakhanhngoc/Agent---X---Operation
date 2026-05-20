import { forwardRef } from "react";
import type { FieldError } from "react-hook-form";
import { Label } from "@/components/ui/Label";
import { FormError } from "@/components/forms/FormError";

export function Field({
  label, required, children, className, error,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
  error?: FieldError;
}) {
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <Label>
        {label}
        {required && <span className="text-red-600 ml-0.5">*</span>}
      </Label>
      {children}
      <FormError error={error} />
    </div>
  );
}

export const SelectInput = forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { options: readonly string[]; allowBlank?: boolean }
>(({ options, allowBlank, ...rest }, ref) => (
  <select
    ref={ref}
    className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
    {...rest}
  >
    {allowBlank && <option value="">—</option>}
    {options.map((o) => (
      <option key={o} value={o}>
        {o}
      </option>
    ))}
  </select>
));
SelectInput.displayName = "SelectInput";

export const STATUS_OPTIONS = ["PLANNED", "PROCURED", "IN_USE", "MAINTENANCE", "RETIRED", "DISPOSED"] as const;
export const ENV_OPTIONS = ["PROD", "STAGING", "DEV", "TEST"] as const;
export const CRIT_OPTIONS = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
