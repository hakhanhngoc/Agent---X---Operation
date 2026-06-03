import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Boxes } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useServicesByCi } from "@/hooks/useServices";
import type { ServiceHealthStatus, ServiceState, ServiceType } from "@/types/service";

interface Props {
  ciId: number;
}

const STATE_BADGE: Record<ServiceState, string> = {
  PLANNED:    "bg-slate-100 text-slate-700",
  DESIGNED:   "bg-blue-100 text-blue-700",
  RESERVED:   "bg-amber-100 text-amber-700",
  ACTIVE:     "bg-emerald-100 text-emerald-700",
  SUSPENDED:  "bg-orange-100 text-orange-700",
  TERMINATED: "bg-slate-200 text-slate-500",
};

const HEALTH_BADGE: Record<ServiceHealthStatus, string> = {
  UP:       "bg-emerald-100 text-emerald-700",
  DEGRADED: "bg-amber-100 text-amber-700",
  OUTAGE:   "bg-red-100 text-red-700",
  UNKNOWN:  "bg-slate-100 text-slate-500",
};

const TYPE_BADGE: Record<ServiceType, string> = {
  CFS: "bg-indigo-100 text-indigo-700",
  RFS: "bg-purple-100 text-purple-700",
};

/**
 * "Services using this CI" — đặt trên CI detail page (Server/DB/App/...).
 * Hiển thị list Service đang link tới CI hiện tại. Click vào → mở Service detail.
 * Nếu chưa có service nào → ẩn section luôn để khỏi rối.
 */
export function ServicesUsingCiSection({ ciId }: Props) {
  const { t } = useTranslation();
  const { data, isLoading } = useServicesByCi(ciId);

  if (isLoading) return null;
  if (!data || data.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Boxes className="h-5 w-5" />
          {t("services.cis.services_using_ci")} ({data.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="text-left px-3 py-2 font-medium">{t("services.table.code")}</th>
                <th className="text-left px-3 py-2 font-medium">{t("services.table.name")}</th>
                <th className="text-left px-3 py-2 font-medium">{t("services.table.type")}</th>
                <th className="text-left px-3 py-2 font-medium">{t("services.table.state")}</th>
                <th className="text-left px-3 py-2 font-medium">{t("services.table.health")}</th>
                <th className="text-left px-3 py-2 font-medium">{t("services.table.customer")}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((s) => (
                <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-3 py-2 font-mono text-xs">
                    <Link className="text-blue-600 hover:underline" to={`/services/${s.id}`}>{s.code}</Link>
                  </td>
                  <td className="px-3 py-2">{s.name}</td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${TYPE_BADGE[s.serviceType]}`}>{s.serviceType}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${STATE_BADGE[s.state]}`}>{s.state}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${HEALTH_BADGE[s.healthStatus]}`}>{s.healthStatus}</span>
                  </td>
                  <td className="px-3 py-2 text-slate-600">{s.customerName ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
