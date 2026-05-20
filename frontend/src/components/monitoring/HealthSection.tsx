import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Activity, Plus, Trash2, Link2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import {
  useCiHealth,
  useCiMonitoringLinks,
  useLinkCi,
  useMonitoringSources,
  useUnlinkCi,
} from "@/hooks/useMonitoring";
import { useHealthSocket } from "@/hooks/useHealthSocket";
import { HealthBadge } from "./HealthBadge";

interface Props {
  ciId: number;
}

export function HealthSection({ ciId }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  useHealthSocket(ciId);
  const { data: health, isLoading } = useCiHealth(ciId);
  const { data: links = [] } = useCiMonitoringLinks(ciId);
  const { data: sources = [] } = useMonitoringSources();
  const linkMut = useLinkCi();
  const unlinkMut = useUnlinkCi();

  const [adding, setAdding] = useState(false);
  const [sourceId, setSourceId] = useState<number | "">("");
  const [externalRef, setExternalRef] = useState("");

  async function onLink() {
    if (!sourceId || !externalRef) return;
    try {
      await linkMut.mutateAsync({ ciId, sourceId: Number(sourceId), externalRef });
      toast.success(t("monitoring.linked"));
      setAdding(false);
      setSourceId("");
      setExternalRef("");
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  async function onUnlink(linkId: number) {
    if (!confirm(t("monitoring.confirm_unlink") as string)) return;
    try {
      await unlinkMut.mutateAsync(linkId);
      toast.success(t("monitoring.unlinked"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Activity className="h-4 w-4" />
          {t("monitoring.health_title")}
        </h3>
        {health && <HealthBadge status={health.overallStatus} />}
      </div>

      {isLoading ? (
        <div className="text-xs text-slate-500">Loading…</div>
      ) : health ? (
        <>
          <div className="text-xs text-slate-600">{health.summary}</div>
          {health.updatedAt && (
            <div className="text-[10px] text-slate-400">
              {t("monitoring.updated_at")}: {new Date(health.updatedAt).toLocaleString()}
            </div>
          )}

          <div className="space-y-1">
            {health.perSource.length === 0 ? (
              <div className="text-xs text-slate-400">{t("monitoring.no_source")}</div>
            ) : (
              health.perSource.map((s) => (
                <div key={`${s.sourceId}-${s.externalRef}`} className="flex items-center gap-2 text-xs py-1 border-b border-slate-100 last:border-0">
                  <HealthBadge status={s.status} />
                  <span className="font-medium">{s.sourceCode}</span>
                  <span className="text-slate-500 font-mono truncate flex-1">{s.externalRef}</span>
                  {s.message && <span className="text-slate-600 italic truncate">— {s.message}</span>}
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <Alert variant="destructive">{t("monitoring.load_failed")}</Alert>
      )}

      <Can permission="monitoring.admin">
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">{t("monitoring.links")}</span>
            <Button size="sm" variant="outline" onClick={() => setAdding((v) => !v)}>
              <Plus className="h-3 w-3 mr-1" />
              {t("monitoring.add_link")}
            </Button>
          </div>

          {adding && (
            <div className="flex items-center gap-2">
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value ? Number(e.target.value) : "")}
                className="rounded-md border border-slate-300 px-2 py-1 text-sm"
              >
                <option value="">— Source —</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>{s.code} ({s.type})</option>
                ))}
              </select>
              <Input
                value={externalRef}
                onChange={(e) => setExternalRef(e.target.value)}
                placeholder="external ref (hostid / job|instance)"
                className="flex-1"
              />
              <Button size="sm" onClick={onLink} disabled={!sourceId || !externalRef}>
                <Link2 className="h-3 w-3 mr-1" />
                {t("common.save")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
                {t("common.cancel")}
              </Button>
            </div>
          )}

          <div className="space-y-1">
            {links.length === 0 ? (
              <div className="text-xs text-slate-400">{t("monitoring.no_link")}</div>
            ) : (
              links.map((l) => (
                <div key={l.id} className="flex items-center gap-2 text-xs">
                  <span className="font-medium">{l.sourceCode}</span>
                  <span className="font-mono text-slate-500 flex-1 truncate">{l.externalRef}</span>
                  {l.autoMatched && (
                    <span className="text-[10px] bg-blue-100 text-blue-700 rounded px-1.5 py-0.5">auto</span>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => onUnlink(l.id)}>
                    <Trash2 className="h-3 w-3 text-red-600" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </Can>
    </div>
  );
}
