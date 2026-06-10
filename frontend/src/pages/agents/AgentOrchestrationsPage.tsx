import { useTranslation } from "react-i18next";
import {
  Server, Database, Workflow, Zap, AppWindow, Shield, HardDrive, Share2,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";

interface AgentDef {
  key: string;          // i18n key suffix under "agents."
  href: string;         // target route — sẽ implement sau (placeholder)
  Icon: LucideIcon;
  iconBg: string;       // tailwind class for icon background
  iconFg: string;       // tailwind class for icon color
}

const AGENTS: AgentDef[] = [
  { key: "server",      href: "/agents/server",      Icon: Server,    iconBg: "bg-cyan-50",    iconFg: "text-cyan-600" },
  { key: "database",    href: "/agents/database",    Icon: Database,  iconBg: "bg-blue-50",    iconFg: "text-blue-600" },
  { key: "firewall",    href: "/agents/firewall",    Icon: Shield,    iconBg: "bg-rose-50",    iconFg: "text-rose-600" },
  { key: "storage",     href: "/agents/storage",     Icon: HardDrive, iconBg: "bg-amber-50",   iconFg: "text-amber-600" },
  { key: "loadbalancer", href: "/agents/loadbalancer", Icon: Share2,   iconBg: "bg-teal-50",    iconFg: "text-teal-600" },
  { key: "kafka",       href: "/agents/kafka",       Icon: Workflow,  iconBg: "bg-orange-50",  iconFg: "text-orange-600" },
  { key: "redis",       href: "/agents/redis",       Icon: Zap,       iconBg: "bg-red-50",     iconFg: "text-red-600" },
  { key: "application", href: "/agents/application", Icon: AppWindow, iconBg: "bg-purple-50",  iconFg: "text-purple-600" },
];

export function AgentOrchestrationsPage() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.agent_orchestrations")}</h1>
        <p className="text-sm text-slate-500 mt-1">{t("agents.page_description")}</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {AGENTS.map((a) => {
          const Icon = a.Icon;
          return (
            <a
              key={a.key}
              href={a.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group block"
            >
              <Card className="h-full transition-all hover:border-slate-900 hover:shadow-md">
                <CardContent className="flex flex-col items-center justify-center text-center p-6 gap-3">
                  <div className={`h-16 w-16 rounded-full flex items-center justify-center ${a.iconBg}`}>
                    <Icon className={`h-8 w-8 ${a.iconFg}`} />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 group-hover:text-slate-700">
                      {t(`agents.${a.key}.title`)}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {t(`agents.${a.key}.description`)}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </a>
          );
        })}
      </div>
    </div>
  );
}
