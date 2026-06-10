import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Boxes, Plus, Trash2 } from "lucide-react";
import { Can } from "@/components/auth/Can";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toaster";
import { useServiceList, useDeleteService } from "@/hooks/useServices";
import type { ServiceCriticality, ServiceHealthStatus, ServiceState, ServiceType } from "@/types/service";

const TYPE_OPTIONS: ServiceType[] = ["CFS", "RFS"];
const STATE_OPTIONS: ServiceState[] = ["PLANNED", "DESIGNED", "RESERVED", "ACTIVE", "SUSPENDED", "TERMINATED"];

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

const CRIT_BADGE: Record<ServiceCriticality, string> = {
  CRITICAL: "bg-red-100 text-red-700",
  HIGH:     "bg-orange-100 text-orange-700",
  MEDIUM:   "bg-amber-100 text-amber-700",
  LOW:      "bg-slate-100 text-slate-600",
};

export function ServiceListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  // Debounced `q` — fire query 350ms sau khi user dừng gõ thay vì mỗi keystroke.
  const [dq, setDq] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setDq(q), 350);
    return () => clearTimeout(id);
  }, [q]);
  const [type, setType] = useState<ServiceType | "">("");
  const [state, setState] = useState<ServiceState | "">("");
  const [page, setPage] = useState(0);

  const filter = {
    q: dq || undefined,
    types: type ? [type] : undefined,
    states: state ? [state] : undefined,
  };
  const { data, isLoading } = useServiceList(filter, page, 25, "updatedAt,desc");
  const del = useDeleteService();

  async function handleDelete(id: number, code: string) {
    if (!confirm(t("common.confirm_delete", { name: code }))) return;
    try {
      await del.mutateAsync(id);
      toast.success(t("common.deleted"), code);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(t("common.operation_failed"), msg);
    }
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Boxes className="h-6 w-6" /> {t("services.title")}
        </h1>
        <Can permission="service.write" role="ADMIN">
          <Button onClick={() => navigate("/services/new")}>
            <Plus className="h-4 w-4 mr-2" />
            {t("common.create")}
          </Button>
        </Can>
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Input
              placeholder={t("common.search")}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
            <select
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              value={type}
              onChange={(e) => {
                setType((e.target.value as ServiceType) || "");
                setPage(0);
              }}
            >
              <option value="">{t("services.filter.all_types")}</option>
              {TYPE_OPTIONS.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
            <select
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              value={state}
              onChange={(e) => {
                setState((e.target.value as ServiceState) || "");
                setPage(0);
              }}
            >
              <option value="">{t("services.filter.all_states")}</option>
              {STATE_OPTIONS.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          {isLoading ? (
            <div className="text-sm text-slate-500 py-8 text-center">{t("common.loading")}</div>
          ) : !data || data.content.length === 0 ? (
            <div className="text-sm text-slate-500 py-8 text-center">{t("common.no_data")}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">{t("services.table.code")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.table.name")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.table.type")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.table.state")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.table.health")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.table.criticality")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.table.customer")}</th>
                    <th className="text-right px-3 py-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {data.content.map((s) => (
                    <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono text-xs">
                        <Link className="text-blue-600 hover:underline" to={`/services/${s.id}`}>{s.code}</Link>
                      </td>
                      <td className="px-3 py-2">{s.name}</td>
                      <td className="px-3 py-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-100 text-indigo-700">{s.serviceType}</span>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${STATE_BADGE[s.state]}`}>{s.state}</span>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${HEALTH_BADGE[s.healthStatus]}`}>{s.healthStatus}</span>
                      </td>
                      <td className="px-3 py-2">
                        {s.businessCriticality && (
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${CRIT_BADGE[s.businessCriticality]}`}>{s.businessCriticality}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{s.customerName ?? "—"}</td>
                      <td className="px-3 py-2 text-right">
                        <Can permission="service.delete" role="ADMIN">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDelete(s.id, s.code)}
                            disabled={del.isPending}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </Can>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 text-xs text-slate-600">
              <span>{data.page + 1} / {data.totalPages} — {data.totalElements} total</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>‹</Button>
                <Button size="sm" variant="outline" disabled={page >= data.totalPages - 1} onClick={() => setPage((p) => p + 1)}>›</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
