import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, History as HistoryIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import {
  useLifecycleHistory,
  useNextStates,
  useTransition,
} from "@/hooks/useLifecycle";
import type { CiStatusCode } from "@/types/lifecycle";

const STATUS_VI: Record<CiStatusCode, string> = {
  PLANNED: "Đã lên kế hoạch",
  PROCURED: "Đã mua sắm",
  IN_USE: "Đang sử dụng",
  MAINTENANCE: "Bảo trì",
  RETIRED: "Ngừng sử dụng",
  DISPOSED: "Đã thanh lý",
};

interface Props {
  ciId: number;
  currentStatus: CiStatusCode;
}

export function LifecycleSection({ ciId, currentStatus }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<CiStatusCode | "">("");
  const [reason, setReason] = useState("");
  const [force, setForce] = useState(false);

  const { data: nextStates = [] } = useNextStates(ciId);
  const { data: history = [] } = useLifecycleHistory(ciId);
  const transition = useTransition(ciId);

  async function submit() {
    if (!target) return;
    try {
      await transition.mutateAsync({ toStatus: target, reason: reason || undefined, force });
      toast.success(t("lifecycle.transitioned"));
      setOpen(false);
      setTarget("");
      setReason("");
      setForce(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(t("common.operation_failed"), msg);
    }
  }

  return (
    <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <HistoryIcon className="h-4 w-4" />
          {t("lifecycle.title")}
        </h3>
        <Can permission="lifecycle.transition">
          <Button size="sm" onClick={() => setOpen(true)} disabled={nextStates.length === 0}>
            {t("lifecycle.transition_btn")}
          </Button>
        </Can>
      </div>

      <div className="text-xs text-slate-500">
        {t("lifecycle.current_status")}: <span className="font-semibold text-slate-700">{STATUS_VI[currentStatus]}</span>
      </div>

      <div className="space-y-1">
        {history.length === 0 ? (
          <div className="text-xs text-slate-400">{t("lifecycle.no_history")}</div>
        ) : (
          history.slice(0, 5).map((e) => (
            <div key={e.id} className="text-xs text-slate-600 flex items-center gap-1">
              <span className="font-mono">{new Date(e.occurredAt).toLocaleDateString()}</span>
              <span className="text-slate-700">{e.fromStatus ? STATUS_VI[e.fromStatus] : "—"}</span>
              <ArrowRight className="h-3 w-3" />
              <span className="font-medium text-slate-900">{STATUS_VI[e.toStatus]}</span>
              {e.reason && <span className="text-slate-500 italic ml-1 truncate">— {e.reason}</span>}
            </div>
          ))
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="bg-white rounded-md shadow-xl w-full max-w-md p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">{t("lifecycle.transition_btn")}</h3>

            <div className="text-xs text-slate-600">
              {t("lifecycle.current_status")}: <span className="font-medium">{STATUS_VI[currentStatus]}</span>
            </div>

            <label className="block text-sm">
              <span className="text-slate-700 mb-1 block">{t("lifecycle.target_status")}</span>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value as CiStatusCode)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">— {t("common.select")} —</option>
                {nextStates.map((s) => (
                  <option key={s} value={s}>{STATUS_VI[s]}</option>
                ))}
                <option disabled>──────────</option>
                {(Object.keys(STATUS_VI) as CiStatusCode[])
                  .filter((s) => s !== currentStatus && !nextStates.includes(s))
                  .map((s) => (
                    <option key={`f-${s}`} value={s}>{STATUS_VI[s]} ({t("lifecycle.requires_force")})</option>
                  ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="text-slate-700 mb-1 block">{t("lifecycle.reason")}</span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                placeholder={t("lifecycle.reason_placeholder") as string}
              />
            </label>

            {target && !nextStates.includes(target) && (
              <Alert variant="destructive">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={force}
                    onChange={(e) => setForce(e.target.checked)}
                  />
                  {t("lifecycle.force_admin_warning")}
                </label>
              </Alert>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button
                onClick={submit}
                disabled={!target || (target && !nextStates.includes(target) && !force)}
              >
                {t("common.confirm")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
