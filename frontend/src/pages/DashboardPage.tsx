import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Server, Database, AppWindow, Activity } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { useAuth } from "@/lib/auth/AuthContext";
import { useDashboardStats } from "@/hooks/useDashboard";
import type { ActivityEntry } from "@/lib/api/dashboard";

const STATUS_COLORS: Record<string, string> = {
  IN_USE: "bg-emerald-500",
  PLANNED: "bg-slate-400",
  PROCURED: "bg-blue-400",
  MAINTENANCE: "bg-amber-500",
  RETIRED: "bg-slate-300",
  DISPOSED: "bg-slate-200",
};

const CRITICALITY_COLORS: Record<string, string> = {
  CRITICAL: "bg-red-600",
  HIGH: "bg-orange-500",
  MEDIUM: "bg-amber-400",
  LOW: "bg-slate-300",
  UNSET: "bg-slate-200",
};

const ENV_COLORS: Record<string, string> = {
  PROD: "bg-red-500",
  STAGING: "bg-amber-400",
  DEV: "bg-blue-400",
  TEST: "bg-violet-400",
  UNSET: "bg-slate-300",
};

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, isLoading, error } = useDashboardStats();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.dashboard")}</h1>
        <p className="text-sm text-slate-500">{t("dashboard.welcome", { name: user?.username })}</p>
      </div>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          icon={<Server className="h-6 w-6 text-teal-600" />}
          title={t("nav.servers")}
          to="/inventory/servers"
          value={data?.totals.server ?? 0}
          loading={isLoading}
        />
        <StatCard
          icon={<Database className="h-6 w-6 text-violet-600" />}
          title={t("nav.databases")}
          to="/inventory/databases"
          value={data?.totals.database ?? 0}
          loading={isLoading}
        />
        <StatCard
          icon={<AppWindow className="h-6 w-6 text-sky-600" />}
          title={t("nav.applications")}
          to="/inventory/applications"
          value={data?.totals.application ?? 0}
          loading={isLoading}
        />
        <StatCard
          icon={<Activity className="h-6 w-6 text-slate-700" />}
          title={t("dashboard.total_ci")}
          to="/inventory/servers"
          value={data?.totals.all ?? 0}
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <BreakdownCard
          title={t("dashboard.by_status")}
          data={data?.byStatus ?? {}}
          colors={STATUS_COLORS}
          loading={isLoading}
        />
        <BreakdownCard
          title={t("dashboard.by_criticality")}
          data={data?.byCriticality ?? {}}
          colors={CRITICALITY_COLORS}
          loading={isLoading}
        />
        <BreakdownCard
          title={t("dashboard.by_environment")}
          data={data?.byEnvironment ?? {}}
          colors={ENV_COLORS}
          loading={isLoading}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.recent_activity")}</CardTitle>
          <CardDescription>{t("dashboard.recent_activity_desc")}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <ActivityFeed items={data?.recentActivity ?? []} loading={isLoading} />
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  icon, title, value, to, loading,
}: { icon: React.ReactNode; title: string; value: number; to: string; loading: boolean }) {
  return (
    <Link to={to} className="block">
      <Card className="hover:shadow-md transition-shadow">
        <CardContent className="flex items-center gap-4 p-5">
          <div className="rounded-lg bg-slate-100 p-3">{icon}</div>
          <div className="flex-1">
            <p className="text-sm font-medium text-slate-600">{title}</p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums">
              {loading ? "—" : value.toLocaleString()}
            </p>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function BreakdownCard({
  title, data, colors, loading,
}: { title: string; data: Record<string, number>; colors: Record<string, string>; loading: boolean }) {
  const { t } = useTranslation();
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <p className="text-sm text-slate-500">{t("common.loading")}</p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-slate-500">{t("common.no_data")}</p>
        ) : (
          entries.map(([key, value]) => {
            const pct = total > 0 ? Math.round((value / total) * 100) : 0;
            const color = colors[key] ?? "bg-slate-400";
            return (
              <div key={key}>
                <div className="flex justify-between text-xs text-slate-700 mb-1">
                  <span className="font-medium">{key}</span>
                  <span className="tabular-nums">{value} <span className="text-slate-400">({pct}%)</span></span>
                </div>
                <div className="h-2 rounded bg-slate-100 overflow-hidden">
                  <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

function ActivityFeed({ items, loading }: { items: ActivityEntry[]; loading: boolean }) {
  const { t } = useTranslation();
  if (loading) return <p className="p-4 text-sm text-slate-500">{t("common.loading")}</p>;
  if (items.length === 0) return <p className="p-4 text-sm text-slate-500">{t("common.no_data")}</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((it, i) => (
        <li key={i} className="px-4 py-3 flex items-start gap-3 text-sm">
          <span className="text-xs text-slate-400 w-32 shrink-0 tabular-nums">
            {new Date(it.occurredAt).toLocaleString()}
          </span>
          <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 w-20 justify-center">
            {it.action}
          </span>
          <span className="text-slate-900">
            <span className="font-medium">{it.username ?? "—"}</span>
            {it.entityType && (
              <span className="text-slate-500">
                {" · "}{it.entityType}{it.entityId ? ` #${it.entityId}` : ""}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
