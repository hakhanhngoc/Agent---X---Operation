import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Ticket as TicketIcon, ExternalLink, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import {
  useCiTickets,
  useCreateTicket,
  useItsmConfigs,
  useLinkTicket,
  useUnlinkTicket,
} from "@/hooks/useItsm";
import type { Ticket, TicketStatusCategory } from "@/types/itsm";

const CAT_COLOR: Record<TicketStatusCategory, string> = {
  OPEN:        "bg-blue-100 text-blue-800",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  RESOLVED:    "bg-emerald-100 text-emerald-800",
  CLOSED:      "bg-slate-100 text-slate-700",
  UNKNOWN:     "bg-slate-100 text-slate-500",
};

interface Props {
  ciId: number;
  ciCode: string;
  ciName: string;
}

export function TicketsSection({ ciId, ciCode, ciName }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const { data: tickets = [], error } = useCiTickets(ciId);
  const { data: configs = [] } = useItsmConfigs();
  const createMut = useCreateTicket();
  const linkMut = useLinkTicket();
  const unlinkMut = useUnlinkTicket();

  const [mode, setMode] = useState<"none" | "create" | "link">("none");
  const [configId, setConfigId] = useState<number | "">("");
  const [summary, setSummary] = useState(`[${ciCode}] `);
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("");
  const [externalId, setExternalId] = useState("");

  function reset() {
    setMode("none");
    setSummary(`[${ciCode}] `);
    setDescription("");
    setPriority("");
    setExternalId("");
    setConfigId("");
  }

  async function onCreate() {
    if (!configId || !summary.trim()) return;
    try {
      await createMut.mutateAsync({
        configId: Number(configId), ciId, summary, description, priority: priority || undefined,
      });
      toast.success(t("itsm.ticket_created"));
      reset();
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  async function onLink() {
    if (!configId || !externalId.trim()) return;
    try {
      await linkMut.mutateAsync({ configId: Number(configId), ciId, externalId });
      toast.success(t("itsm.ticket_linked"));
      reset();
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  async function onUnlink(tk: Ticket) {
    if (!confirm(t("itsm.confirm_unlink") as string)) return;
    try {
      await unlinkMut.mutateAsync(tk.id);
      toast.success(t("itsm.unlinked"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <TicketIcon className="h-4 w-4" />
          {t("itsm.tickets_title")} ({tickets.length})
        </h3>
        <Can permission="itsm.create_ticket">
          <div className="flex gap-1">
            <Button size="sm" variant="outline" onClick={() => setMode(mode === "create" ? "none" : "create")}>
              <Plus className="h-3 w-3 mr-1" />{t("itsm.create_ticket")}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setMode(mode === "link" ? "none" : "link")}>
              {t("itsm.link_existing")}
            </Button>
          </div>
        </Can>
      </div>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      {mode === "create" && (
        <div className="rounded-md border border-slate-200 p-3 space-y-2 bg-slate-50">
          <div className="text-xs text-slate-600">CI: {ciCode} — {ciName}</div>
          <select
            value={configId}
            onChange={(e) => setConfigId(e.target.value ? Number(e.target.value) : "")}
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-sm"
          >
            <option value="">— ITSM config —</option>
            {configs.filter(c => c.enabled).map(c => (
              <option key={c.id} value={c.id}>{c.code} ({c.system})</option>
            ))}
          </select>
          <Input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Summary" />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-sm"
            placeholder="Description (optional)"
          />
          <Input value={priority} onChange={(e) => setPriority(e.target.value)} placeholder="Priority (optional)" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={reset}>{t("common.cancel")}</Button>
            <Button size="sm" onClick={onCreate} disabled={!configId || !summary.trim()}>
              {t("common.create")}
            </Button>
          </div>
        </div>
      )}

      {mode === "link" && (
        <div className="rounded-md border border-slate-200 p-3 space-y-2 bg-slate-50">
          <select
            value={configId}
            onChange={(e) => setConfigId(e.target.value ? Number(e.target.value) : "")}
            className="w-full rounded-md border border-slate-300 px-2 py-1 text-sm"
          >
            <option value="">— ITSM config —</option>
            {configs.filter(c => c.enabled).map(c => (
              <option key={c.id} value={c.id}>{c.code} ({c.system})</option>
            ))}
          </select>
          <Input value={externalId} onChange={(e) => setExternalId(e.target.value)}
                 placeholder="External ID (vd: OPS-123 hoặc sys_id)" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={reset}>{t("common.cancel")}</Button>
            <Button size="sm" onClick={onLink} disabled={!configId || !externalId.trim()}>
              {t("itsm.link")}
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-1">
        {tickets.length === 0 ? (
          <div className="text-xs text-slate-400">{t("itsm.no_ticket")}</div>
        ) : (
          tickets.map((tk) => {
            const cat = tk.statusCategory ?? "UNKNOWN";
            return (
              <div key={tk.id} className="flex items-center gap-2 text-sm py-2 border-b border-slate-100 last:border-0">
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${CAT_COLOR[cat]}`}>
                  {tk.status ?? cat}
                </span>
                <span className="font-mono text-xs text-slate-500">{tk.externalId}</span>
                <span className="text-slate-900 truncate flex-1">{tk.title ?? "—"}</span>
                {tk.externalUrl && (
                  <a href={tk.externalUrl} target="_blank" rel="noreferrer"
                     className="text-blue-600 hover:underline inline-flex items-center gap-1">
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <Can permission="itsm.create_ticket">
                  <Button size="sm" variant="ghost" onClick={() => onUnlink(tk)}>
                    <Trash2 className="h-3 w-3 text-red-600" />
                  </Button>
                </Can>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
