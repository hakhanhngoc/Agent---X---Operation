import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LayoutDashboard, Server, Database, AppWindow, Users, History, Network, HardDrive, Cloud,
  ShieldCheck, KeyRound, Router, FileText, Bell, Activity, Ticket, AlertOctagon, BookOpen,
  Workflow, BarChart3, FileBarChart2, Radar, Lock, Shield, UserCog, ChevronRight, Bot,
  Boxes, Layers,
} from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  icon: typeof LayoutDashboard;
  key: string;
  permission?: string;
  role?: string;
}

interface NavGroup {
  id: string;          // stable identifier for localStorage
  titleKey: string;    // i18n key
  items: NavItem[];
}

// 5 nhóm theo mental model người dùng: daily-use trên cùng, admin/setup ở dưới.
// Trong từng nhóm: item dùng nhiều nhất trên cùng.
const GROUPS: NavGroup[] = [
  {
    id: "overview",
    titleKey: "nav.group.overview",
    items: [
      { to: "/",              icon: LayoutDashboard, key: "nav.dashboard" },
      { to: "/dashboards",    icon: BarChart3,       key: "nav.dashboards",    permission: "dashboard.read" },
      { to: "/reports",       icon: FileBarChart2,   key: "nav.reports",       permission: "report.read" },
      { to: "/notifications", icon: Bell,            key: "nav.notifications" },
    ],
  },
  {
    id: "operations",
    titleKey: "nav.group.operations",
    items: [
      { to: "/incidents", icon: AlertOctagon, key: "nav.incidents",             permission: "incident.read" },
      { to: "/runbooks",  icon: BookOpen,     key: "nav.runbooks",              permission: "runbook.read" },
      { to: "/discovery", icon: Radar,        key: "nav.discovery",             permission: "discovery.read" },
      { to: "/agents",    icon: Bot,          key: "nav.agent_orchestrations" },
    ],
  },
  {
    id: "inventory",
    titleKey: "nav.group.inventory",
    items: [
      { to: "/inventory/discovery",          icon: Radar,       key: "nav.inventory_discovery", permission: "ci.read" },
      { to: "/inventory/servers",            icon: Server,      key: "nav.servers",            permission: "ci.read" },
      { to: "/inventory/databases",          icon: Database,    key: "nav.databases",          permission: "ci.read" },
      { to: "/inventory/applications",       icon: AppWindow,   key: "nav.applications",       permission: "ci.read" },
      { to: "/inventory/network-devices",    icon: Router,      key: "nav.network_devices",    permission: "ci.read" },
      { to: "/inventory/storage",            icon: HardDrive,   key: "nav.storage",            permission: "ci.read" },
      { to: "/inventory/cloud-resources",    icon: Cloud,       key: "nav.cloud_resources",    permission: "ci.read" },
      { to: "/inventory/software-licenses",  icon: KeyRound,    key: "nav.software_licenses",  permission: "ci.read" },
      { to: "/inventory/ssl-certificates",   icon: ShieldCheck, key: "nav.ssl_certificates",   permission: "ci.read" },
      { to: "/inventory/dependency-graph",   icon: Network,     key: "nav.dependency_graph",   permission: "ci.read" },
      { to: "/contracts",                    icon: FileText,    key: "nav.contracts",          permission: "contract.read" },
    ],
  },
  {
    id: "services",
    titleKey: "nav.group.services",
    items: [
      { to: "/services",               icon: Boxes,  key: "nav.services",          permission: "service.read" },
      { to: "/service-specifications", icon: Layers, key: "nav.service_catalog",   permission: "service.read" },
    ],
  },
  {
    id: "integrations",
    titleKey: "nav.group.integrations",
    items: [
      { to: "/settings/monitoring",     icon: Activity, key: "nav.monitoring",     permission: "monitoring.admin" },
      { to: "/settings/itsm",           icon: Ticket,   key: "nav.itsm",           permission: "itsm.admin" },
      { to: "/settings/rca-rules",      icon: Workflow, key: "nav.rca_rules",      permission: "rca.admin" },
      { to: "/settings/auth-providers", icon: UserCog,  key: "nav.auth_providers", permission: "auth_provider.admin" },
    ],
  },
  {
    id: "admin",
    titleKey: "nav.group.admin",
    items: [
      { to: "/users",                          icon: Users,   key: "nav.users",                  role: "ADMIN" },
      { to: "/settings/discovery-credentials", icon: Lock,    key: "nav.discovery_credentials",  permission: "discovery.admin" },
      { to: "/settings/security-events",       icon: Shield,  key: "nav.security_events",        permission: "security_event.read" },
      { to: "/audit",                          icon: History, key: "nav.audit",                  permission: "audit.read" },
    ],
  },
];

const STORAGE_KEY = "agentx-sidebar-collapsed";
// Mặc định: 3 nhóm daily-use mở (overview + operations + inventory), 2 nhóm
// admin/setup đóng.
const DEFAULT_COLLAPSED = new Set(["integrations", "admin"]);

function loadCollapsed(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set(DEFAULT_COLLAPSED);
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set(DEFAULT_COLLAPSED);
  }
}

function saveCollapsed(s: Set<string>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(s)));
}

export function Sidebar() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { hasPermission, hasRole } = useAuth();
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed);

  const isAllowed = (it: NavItem) => {
    if (it.role && !hasRole(it.role)) return false;
    if (it.permission && !hasPermission(it.permission) && !hasRole("ADMIN")) return false;
    return true;
  };

  // Visible groups (filter hidden items + drop empty groups)
  const visibleGroups = GROUPS
    .map((g) => ({ ...g, items: g.items.filter(isAllowed) }))
    .filter((g) => g.items.length > 0);

  // Auto-expand group containing active route (run once per pathname change)
  useEffect(() => {
    const activeGroup = visibleGroups.find((g) =>
      g.items.some((it) => pathname === it.to || (it.to !== "/" && pathname.startsWith(it.to)))
    );
    if (activeGroup && collapsed.has(activeGroup.id)) {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(activeGroup.id);
        saveCollapsed(next);
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      saveCollapsed(next);
      return next;
    });
  };

  return (
    <aside className="w-60 shrink-0 border-r border-slate-200 bg-white overflow-y-auto">
      <div className="px-6 py-4 border-b border-slate-200">
        <h1 className="text-4xl font-bold text-slate-900 leading-tight">Agent-X</h1>
        <p className="text-sm text-slate-500">{t("app.title")}</p>
      </div>
      <nav className="p-3 space-y-3">
        {visibleGroups.map((g) => {
          const isCollapsed = collapsed.has(g.id);
          return (
            <div key={g.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggle(g.id)}
                className="w-full flex items-center justify-between px-3 py-1 text-[11px] uppercase font-semibold tracking-wide text-slate-500 hover:text-slate-700"
              >
                <span>{t(g.titleKey)}</span>
                <ChevronRight className={cn("h-3 w-3 transition-transform", !isCollapsed && "rotate-90")} />
              </button>
              {!isCollapsed && (
                <div className="space-y-0.5">
                  {g.items.map((it) => {
                    const active = pathname === it.to || (it.to !== "/" && pathname.startsWith(it.to));
                    const Icon = it.icon;
                    return (
                      <Link
                        key={it.to}
                        to={it.to}
                        className={cn(
                          "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                          active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{t(it.key)}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
