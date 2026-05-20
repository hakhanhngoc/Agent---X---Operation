import { AlertTriangle, CheckCircle2, HelpCircle, XOctagon } from "lucide-react";
import type { HealthStatus } from "@/types/monitoring";

const ICON: Record<HealthStatus, JSX.Element> = {
  UP:       <CheckCircle2 className="h-3 w-3" />,
  DOWN:     <XOctagon className="h-3 w-3" />,
  DEGRADED: <AlertTriangle className="h-3 w-3" />,
  UNKNOWN:  <HelpCircle className="h-3 w-3" />,
};

const COLOR: Record<HealthStatus, string> = {
  UP:       "bg-emerald-100 text-emerald-800",
  DOWN:     "bg-red-100 text-red-800",
  DEGRADED: "bg-amber-100 text-amber-800",
  UNKNOWN:  "bg-slate-100 text-slate-700",
};

export function HealthBadge({ status, label }: { status: HealthStatus; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${COLOR[status]}`}>
      {ICON[status]}
      {label ?? status}
    </span>
  );
}
