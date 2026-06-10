import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Boxes, Edit, Trash2, Activity, GitBranch, Heart, Clock, BarChart3, Plus, Trash } from "lucide-react";
import { AxiosError } from "axios";
import { Can } from "@/components/auth/Can";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toaster";
import { CiSearchPicker, type PickedCi } from "@/components/inventory/CiSearchPicker";
import { ServicePickerDialog, collectTreeIds } from "@/components/services/ServicePickerDialog";
import {
  useServiceDetail, useDeleteService, useServiceCis, useLinkCi, useUnlinkCi,
  useServiceTree, useServiceNextStates, useTransitionService, useServiceStateHistory,
  useServiceHealth, useServiceSlaHistory, useAddChild, useRemoveChild,
} from "@/hooks/useServices";
import type {
  ServiceHealthStatus, ServiceLinkRole, ServiceState, ServiceTreeNode,
} from "@/types/service";
import type { ApiError } from "@/lib/auth/types";

type Tab = "overview" | "cis" | "tree" | "health" | "history";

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

export function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const numericId = id ? Number(id) : undefined;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("overview");

  const { data: service, isLoading } = useServiceDetail(numericId);
  const del = useDeleteService();

  if (!numericId) return null;
  if (isLoading) return <div className="p-6 text-slate-500">{t("common.loading")}</div>;
  if (!service) return <div className="p-6 text-slate-500">{t("common.no_data")}</div>;

  async function handleDelete() {
    if (!service) return;
    if (!confirm(t("common.confirm_delete", { name: service.code }))) return;
    try {
      await del.mutateAsync(service.id);
      toast.success(t("common.deleted"), service.code);
      navigate("/services");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(t("common.operation_failed"), msg);
    }
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Boxes className="h-6 w-6" />
            <span className="font-mono text-base">{service.code}</span> · {service.name}
          </h1>
          <div className="mt-1 flex gap-2 items-center text-xs">
            <span className="px-1.5 py-0.5 rounded font-medium bg-indigo-100 text-indigo-700">{service.serviceType}</span>
            <span className={`px-1.5 py-0.5 rounded font-medium ${STATE_BADGE[service.state]}`}>{service.state}</span>
            <span className={`px-1.5 py-0.5 rounded font-medium ${HEALTH_BADGE[service.healthStatus]}`}>{service.healthStatus}</span>
            {service.customerName && <span className="text-slate-500">Khách hàng: {service.customerName}</span>}
          </div>
        </div>
        <div className="flex gap-2">
          <Can permission="service.write" role="ADMIN">
            <Button variant="outline" onClick={() => navigate(`/services/${service.id}/edit`)}>
              <Edit className="h-4 w-4 mr-2" /> {t("common.edit")}
            </Button>
          </Can>
          <Can permission="service.delete" role="ADMIN">
            <Button variant="outline" onClick={handleDelete} disabled={del.isPending}>
              <Trash2 className="h-4 w-4 mr-2" /> {t("common.delete")}
            </Button>
          </Can>
        </div>
      </div>

      <div className="flex border-b border-slate-200 gap-1">
        <TabBtn active={tab === "overview"} onClick={() => setTab("overview")} icon={Activity} label={t("services.tab.overview")} />
        <TabBtn active={tab === "cis"} onClick={() => setTab("cis")} icon={Boxes} label={t("services.tab.cis")} />
        <TabBtn active={tab === "tree"} onClick={() => setTab("tree")} icon={GitBranch} label={t("services.tab.tree")} />
        <TabBtn active={tab === "health"} onClick={() => setTab("health")} icon={Heart} label={t("services.tab.health")} />
        <TabBtn active={tab === "history"} onClick={() => setTab("history")} icon={Clock} label={t("services.tab.history")} />
      </div>

      {tab === "overview" && <OverviewTab id={numericId} />}
      {tab === "cis" && <CisTab id={numericId} />}
      {tab === "tree" && <TreeTab id={numericId} />}
      {tab === "health" && <HealthTab id={numericId} />}
      {tab === "history" && <HistoryTab id={numericId} />}
    </div>
  );
}

function TabBtn({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
        active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

// ============================================================================
// Overview tab
// ============================================================================

function OverviewTab({ id }: { id: number }) {
  const { t } = useTranslation();
  const { data: service } = useServiceDetail(id);
  const { data: nextStates } = useServiceNextStates(id);
  const transition = useTransitionService(id);
  const toast = useToast();

  async function handleTransition(toState: ServiceState) {
    const reason = prompt(t("services.transition.reason_prompt")) || undefined;
    if (reason === undefined && !confirm(t("services.transition.confirm"))) return;
    try {
      await transition.mutateAsync({ toState, reason });
      toast.success(t("common.updated"));
    } catch (e) {
      const ax = e as AxiosError<ApiError>;
      toast.error(t("common.operation_failed"), ax.response?.data?.message ?? ax.message);
    }
  }

  if (!service) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card className="md:col-span-2">
        <CardHeader><CardTitle>{t("services.section.identity")}</CardTitle></CardHeader>
        <CardContent>
          <Kv k={t("services.field.description")}>{service.description ?? "—"}</Kv>
          <Kv k={t("services.field.specification")}>{service.specificationCode ?? "—"}</Kv>
          <Kv k={t("services.field.customer_name")}>{service.customerName ?? "—"}</Kv>
          <Kv k={t("services.field.customer_ref")}>{service.customerRef ?? "—"}</Kv>
          <Kv k={t("services.field.criticality")}>{service.businessCriticality ?? "—"}</Kv>
          <Kv k={t("services.field.sla_target")}>{service.slaTargetPct != null ? `${service.slaTargetPct}%` : "—"}</Kv>
          <Kv k={t("services.field.sla_current")}>{service.slaCurrentPct != null ? `${service.slaCurrentPct}%` : "—"}</Kv>
          <Kv k={t("services.field.start_date")}>{service.startDate ?? "—"}</Kv>
          <Kv k={t("services.field.end_date")}>{service.endDate ?? "—"}</Kv>
          <Kv k={t("services.field.notes")}>{service.notes ?? "—"}</Kv>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("services.section.lifecycle")}</CardTitle></CardHeader>
        <CardContent>
          <div className="text-xs text-slate-600 mb-2">{t("services.lifecycle.current")}:</div>
          <div className={`inline-block px-2 py-1 rounded text-sm font-medium ${STATE_BADGE[service.state]}`}>{service.state}</div>
          <div className="text-xs text-slate-600 mt-4 mb-2">{t("services.lifecycle.next")}:</div>
          {nextStates && nextStates.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <Can permission="service.transition" role="ADMIN">
                {nextStates.map((s) => (
                  <Button key={s} size="sm" variant="outline" onClick={() => handleTransition(s)}>
                    → {s}
                  </Button>
                ))}
              </Can>
            </div>
          ) : (
            <div className="text-xs text-slate-400 italic">{t("services.lifecycle.terminal")}</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Kv({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 py-1.5 border-b border-slate-100 last:border-0 text-sm">
      <span className="text-xs text-slate-500 min-w-[160px]">{k}</span>
      <span className="text-slate-900">{children}</span>
    </div>
  );
}

// ============================================================================
// CIs tab — link/unlink CI with role
// ============================================================================

function CisTab({ id }: { id: number }) {
  const { t } = useTranslation();
  const { data: links } = useServiceCis(id);
  const link = useLinkCi(id);
  const unlink = useUnlinkCi(id);
  const toast = useToast();
  const [picked, setPicked] = useState<PickedCi | undefined>(undefined);
  const [role, setRole] = useState<ServiceLinkRole>("USES");

  async function handleLink() {
    if (!picked) return;
    try {
      await link.mutateAsync({ ciId: picked.id, role });
      toast.success(t("common.created"), picked.code);
      setPicked(undefined);
    } catch (e) {
      const ax = e as AxiosError<ApiError>;
      toast.error(t("common.operation_failed"), ax.response?.data?.message ?? ax.message);
    }
  }

  async function handleUnlink(linkId: number, code: string) {
    if (!confirm(t("services.cis.confirm_unlink", { name: code }))) return;
    try {
      await unlink.mutateAsync(linkId);
      toast.success(t("common.deleted"), code);
    } catch (e) {
      const ax = e as AxiosError<ApiError>;
      toast.error(t("common.operation_failed"), ax.response?.data?.message ?? ax.message);
    }
  }

  return (
    <div className="space-y-4">
      <Can permission="service.write" role="ADMIN">
        <Card>
          <CardHeader><CardTitle>{t("services.cis.link_title")}</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="text-xs text-slate-500 mb-1 block">{t("services.cis.pick_ci")}</label>
              <CiSearchPicker value={picked} onChange={setPicked} />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t("services.cis.role")}</label>
              <select
                className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                value={role}
                onChange={(e) => setRole(e.target.value as ServiceLinkRole)}
              >
                {(["HOSTS", "USES", "DEPENDS_ON", "PROVIDES"] as ServiceLinkRole[]).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <Button type="button" onClick={handleLink} disabled={!picked || link.isPending}>
              <Plus className="h-4 w-4 mr-2" /> {t("services.cis.link_btn")}
            </Button>
          </CardContent>
        </Card>
      </Can>

      <Card>
        <CardHeader>
          <CardTitle>{t("services.cis.list_title")} ({links?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {!links || links.length === 0 ? (
            <div className="text-sm text-slate-500 py-4 text-center">{t("common.no_data")}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">{t("services.cis.col_code")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.cis.col_name")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.cis.col_type")}</th>
                    <th className="text-left px-3 py-2 font-medium">{t("services.cis.col_role")}</th>
                    <th className="text-right px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {links.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100">
                      <td className="px-3 py-2 font-mono text-xs">{l.ciCode}</td>
                      <td className="px-3 py-2">{l.ciName}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">{l.ciResourceType}</td>
                      <td className="px-3 py-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">{l.role}</span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Can permission="service.write" role="ADMIN">
                          <Button size="sm" variant="outline" onClick={() => handleUnlink(l.id, l.ciCode ?? "")}>
                            <Trash className="h-3 w-3" />
                          </Button>
                        </Can>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Tree tab — indented list of descendants
// ============================================================================

function TreeTab({ id }: { id: number }) {
  const { t } = useTranslation();
  const { data: tree, isLoading } = useServiceTree(id);
  const addChild = useAddChild(id);
  const removeChild = useRemoveChild(id);
  const toast = useToast();
  const [pickerOpen, setPickerOpen] = useState(false);

  // Exclude self + all descendants để tránh tạo cycle khi pick.
  const excludeIds = collectTreeIds(tree);

  async function handlePickChild(childId: number) {
    try {
      await addChild.mutateAsync({ childId });
      toast.success(t("common.created"));
    } catch (e) {
      const ax = e as AxiosError<ApiError>;
      toast.error(t("common.operation_failed"), ax.response?.data?.message ?? ax.message);
    }
  }

  async function handleRemoveChild(childId: number) {
    if (!confirm(t("services.tree.confirm_remove"))) return;
    try {
      await removeChild.mutateAsync(childId);
      toast.success(t("common.deleted"));
    } catch (e) {
      const ax = e as AxiosError<ApiError>;
      toast.error(t("common.operation_failed"), ax.response?.data?.message ?? ax.message);
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t("services.tree.title")}</CardTitle>
          <Can permission="service.write" role="ADMIN">
            <Button size="sm" variant="outline" onClick={() => setPickerOpen(true)}>
              <Plus className="h-4 w-4 mr-2" /> {t("services.tree.add_child")}
            </Button>
          </Can>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-sm text-slate-500 py-4 text-center">{t("common.loading")}</div>
          ) : tree ? (
            <div className="space-y-1">
              <TreeRow node={tree} onRemove={(cid) => handleRemoveChild(cid)} rootId={id} />
            </div>
          ) : null}
        </CardContent>
      </Card>
      <ServicePickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(svc) => handlePickChild(svc.id)}
        excludeIds={excludeIds}
        hint={t("services.tree.picker_hint")}
      />
    </>
  );
}

function TreeRow({ node, onRemove, rootId, ancestorIsRoot = true }: { node: ServiceTreeNode; onRemove?: (id: number) => void; rootId: number; ancestorIsRoot?: boolean }) {
  const { t } = useTranslation();
  // Depth-driven indent via CSS variable — avoids inline style lint warning.
  const indentStyle = { "--tree-indent": `${node.depth * 24 + 8}px` } as React.CSSProperties;
  return (
    <>
      <div
        className="flex items-center gap-2 py-1 hover:bg-slate-50 rounded px-2 pl-[var(--tree-indent)]"
        style={indentStyle}
      >
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${node.serviceType === "CFS" ? "bg-indigo-100 text-indigo-700" : "bg-purple-100 text-purple-700"}`}>{node.serviceType}</span>
        <Link to={`/services/${node.id}`} className="font-mono text-xs text-blue-600 hover:underline">{node.code}</Link>
        <span className="text-sm">{node.name}</span>
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${STATE_BADGE[node.state]}`}>{node.state}</span>
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${HEALTH_BADGE[node.healthStatus]}`}>{node.healthStatus}</span>
        {node.id !== rootId && ancestorIsRoot && onRemove && (
          <Can permission="service.write" role="ADMIN">
            <button
              type="button"
              onClick={() => onRemove(node.id)}
              className="ml-auto text-red-500 hover:text-red-700"
              aria-label={t("services.tree.remove_child")}
              title={t("services.tree.remove_child")}
            >
              <Trash className="h-3.5 w-3.5" />
            </button>
          </Can>
        )}
      </div>
      {node.children.map((c) => (
        <TreeRow key={c.id} node={c} onRemove={onRemove} rootId={rootId} ancestorIsRoot={node.id === rootId} />
      ))}
    </>
  );
}

// ============================================================================
// Health tab — aggregate + SLA history
// ============================================================================

function HealthTab({ id }: { id: number }) {
  const { t } = useTranslation();
  const { data: health, isLoading } = useServiceHealth(id, 30_000); // poll 30s
  const { data: sla } = useServiceSlaHistory(id);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>{t("services.health.title")}</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-sm text-slate-500 py-4 text-center">{t("common.loading")}</div>
          ) : !health ? (
            <div className="text-sm text-slate-500 py-4 text-center">{t("common.no_data")}</div>
          ) : (
            <>
              <div className="flex items-center gap-4 mb-4">
                <span className={`px-3 py-1.5 rounded text-sm font-bold ${HEALTH_BADGE[health.overallStatus]}`}>
                  {health.overallStatus}
                </span>
                <div className="text-xs text-slate-600">
                  {health.linkedCiCount} CI linked: {health.ciDownCount} DOWN · {health.ciDegradedCount} DEGRADED · {health.ciUnknownCount} UNKNOWN
                </div>
              </div>
              {health.ciHealth.length > 0 && (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">{t("services.cis.col_code")}</th>
                      <th className="text-left px-3 py-2 font-medium">{t("services.cis.col_name")}</th>
                      <th className="text-left px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {health.ciHealth.map((c) => (
                      <tr key={c.ciId} className="border-b border-slate-100">
                        <td className="px-3 py-2 font-mono text-xs">{c.ciCode}</td>
                        <td className="px-3 py-2">{c.ciName}</td>
                        <td className="px-3 py-2">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            c.status === "UP" ? "bg-emerald-100 text-emerald-700"
                            : c.status === "DOWN" ? "bg-red-100 text-red-700"
                            : c.status === "DEGRADED" ? "bg-amber-100 text-amber-700"
                            : "bg-slate-100 text-slate-500"
                          }`}>{c.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><BarChart3 className="h-5 w-5" /> {t("services.sla.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          {!sla || sla.length === 0 ? (
            <div className="text-sm text-slate-500 py-4 text-center">{t("services.sla.empty")}</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Period</th>
                  <th className="text-right px-3 py-2 font-medium">Uptime %</th>
                  <th className="text-right px-3 py-2 font-medium">Target %</th>
                  <th className="text-left px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {sla.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100">
                    <td className="px-3 py-2 text-xs">{r.periodStart} → {r.periodEnd}</td>
                    <td className="px-3 py-2 text-right font-mono">{r.slaActualPct}%</td>
                    <td className="px-3 py-2 text-right font-mono text-slate-500">{r.slaTargetPct != null ? `${r.slaTargetPct}%` : "—"}</td>
                    <td className="px-3 py-2">
                      {r.breached ? <span className="text-red-700 font-medium">BREACHED</span> : <span className="text-emerald-700">OK</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// History tab — state transitions
// ============================================================================

function HistoryTab({ id }: { id: number }) {
  const { t } = useTranslation();
  const { data: history, isLoading } = useServiceStateHistory(id);

  return (
    <Card>
      <CardHeader><CardTitle>{t("services.history.title")}</CardTitle></CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-sm text-slate-500 py-4 text-center">{t("common.loading")}</div>
        ) : !history || history.length === 0 ? (
          <div className="text-sm text-slate-500 py-4 text-center">{t("common.no_data")}</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="text-left px-3 py-2 font-medium">{t("audit.time")}</th>
                <th className="text-left px-3 py-2 font-medium">From</th>
                <th className="text-left px-3 py-2 font-medium">To</th>
                <th className="text-left px-3 py-2 font-medium">Reason</th>
                <th className="text-left px-3 py-2 font-medium">Forced</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-b border-slate-100">
                  <td className="px-3 py-2 text-xs">{new Date(h.occurredAt).toLocaleString()}</td>
                  <td className="px-3 py-2">
                    {h.fromState && <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${STATE_BADGE[h.fromState]}`}>{h.fromState}</span>}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${STATE_BADGE[h.toState]}`}>{h.toState}</span>
                  </td>
                  <td className="px-3 py-2 text-slate-600">{h.reason ?? "—"}</td>
                  <td className="px-3 py-2">{h.forced ? <span className="text-red-700">⚠ forced</span> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
