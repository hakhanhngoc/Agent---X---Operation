import { useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft, AlertCircle, AlertTriangle, Info, RefreshCw, MessageSquare,
  CheckCircle2, XCircle, BookOpen, Send
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import {
  useChangeIncidentStatus, useCommentIncident, useIncidentDetail, useReevaluateIncident
} from "@/hooks/useIncidents";
import type { IncidentSeverity, IncidentStatus, IncidentSuspect } from "@/types/incident";

const STATUS_COLOR: Record<IncidentStatus, string> = {
  OPEN:          "bg-red-100 text-red-800",
  INVESTIGATING: "bg-amber-100 text-amber-800",
  RESOLVED:      "bg-emerald-100 text-emerald-800",
  CLOSED:        "bg-slate-100 text-slate-700",
};

function severityIcon(sev: IncidentSeverity) {
  if (sev === "ERROR") return <AlertCircle className="h-5 w-5 text-red-600" />;
  if (sev === "WARNING") return <AlertTriangle className="h-5 w-5 text-amber-600" />;
  return <Info className="h-5 w-5 text-blue-500" />;
}

function routeForType(rt: string | null | undefined): string | null {
  if (!rt) return null;
  switch (rt) {
    case "SERVER": return "servers";
    case "DATABASE": return "databases";
    case "APPLICATION": return "applications";
    case "NETWORK_DEVICE": return "network-devices";
    case "STORAGE": return "storage";
    case "CLOUD_RESOURCE": return "cloud-resources";
    case "SOFTWARE_LICENSE": return "software-licenses";
    case "SSL_CERTIFICATE": return "ssl-certificates";
    default: return null;
  }
}

export function IncidentDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const numericId = id ? Number(id) : undefined;
  const { data, isLoading, error } = useIncidentDetail(numericId);
  const commentMut = useCommentIncident(numericId ?? 0);
  const statusMut = useChangeIncidentStatus(numericId ?? 0);
  const reevalMut = useReevaluateIncident(numericId ?? 0);

  const [comment, setComment] = useState("");

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error) return <Alert variant="destructive">{String(error)}</Alert>;
  if (!data) return null;

  const { incident, suspects, timeline } = data;

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return;
    try {
      await commentMut.mutateAsync(comment.trim());
      setComment("");
      toast.success(t("incidents.commented"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const changeStatus = async (to: IncidentStatus, msg?: string) => {
    try {
      await statusMut.mutateAsync({ status: to, message: msg });
      toast.success(t("incidents.status_changed"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const reevaluate = async () => {
    try {
      await reevalMut.mutateAsync();
      toast.success(t("incidents.reevaluated"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate("/incidents")}>
            <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
          </Button>
          {severityIcon(incident.severity)}
          <h1 className="text-2xl font-bold text-slate-900">{incident.title}</h1>
          <span className="text-sm font-mono text-slate-500">{incident.code}</span>
        </div>
        <div className="flex gap-2">
          <Can permission="incident.write">
            <Button variant="outline" size="sm" onClick={reevaluate}>
              <RefreshCw className="h-4 w-4 mr-1" />{t("incidents.reevaluate")}
            </Button>
          </Can>
          <Can permission="incident.close">
            {incident.status === "OPEN" && (
              <Button variant="outline" size="sm" onClick={() => changeStatus("INVESTIGATING")}>
                {t("incidents.start_investigating")}
              </Button>
            )}
            {(incident.status === "OPEN" || incident.status === "INVESTIGATING") && (
              <Button size="sm" onClick={() => {
                const msg = prompt(t("incidents.resolution_prompt") as string) ?? undefined;
                changeStatus("RESOLVED", msg);
              }}>
                <CheckCircle2 className="h-4 w-4 mr-1" />Resolve
              </Button>
            )}
            {incident.status === "RESOLVED" && (
              <Button size="sm" onClick={() => changeStatus("CLOSED")}>
                <XCircle className="h-4 w-4 mr-1" />{t("incidents.close_btn")}
              </Button>
            )}
            {(incident.status === "RESOLVED" || incident.status === "CLOSED") && (
              <Button variant="outline" size="sm" onClick={() => changeStatus("OPEN")}>
                {t("incidents.reopen_btn")}
              </Button>
            )}
          </Can>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center text-sm">
        <span className={`inline-flex items-center px-2 py-0.5 rounded ${STATUS_COLOR[incident.status]}`}>
          {incident.status}
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700">
          {incident.severity}
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700">
          {incident.source}{incident.sourceRef ? ` · ${incident.sourceRef}` : ""}
        </span>
        <span className="text-slate-500">{t("incidents.opened_at_label")} {new Date(incident.openedAt).toLocaleString()}</span>
        {incident.closedAt && <span className="text-slate-500">{t("incidents.closed_at_label")} {new Date(incident.closedAt).toLocaleString()}</span>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 space-y-4">
          {incident.description && (
            <div className="bg-white border border-slate-200 rounded-md p-4">
              <h3 className="text-sm font-semibold mb-1">{t("incidents.section_description")}</h3>
              <div className="text-sm whitespace-pre-line text-slate-700">{incident.description}</div>
            </div>
          )}

          {incident.resolution && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-md p-4">
              <h3 className="text-sm font-semibold mb-1 text-emerald-900">{t("incidents.section_resolution")}</h3>
              <div className="text-sm whitespace-pre-line text-emerald-800">{incident.resolution}</div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-md p-4">
            <h3 className="text-sm font-semibold mb-2">Timeline</h3>
            <ul className="space-y-2 text-sm">
              {timeline.map((e) => (
                <li key={e.id} className="border-l-2 border-slate-200 pl-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wide font-mono text-slate-500 bg-slate-100 rounded px-1.5 py-0.5">
                      {e.type}
                    </span>
                    <span className="text-[11px] text-slate-400">{new Date(e.occurredAt).toLocaleString()}</span>
                  </div>
                  {e.message && <div className="text-slate-700 mt-0.5 whitespace-pre-line">{e.message}</div>}
                </li>
              ))}
            </ul>
          </div>

          <Can permission="incident.write">
            <form onSubmit={submitComment} className="bg-white border border-slate-200 rounded-md p-4 space-y-2">
              <h3 className="text-sm font-semibold flex items-center gap-1">
                <MessageSquare className="h-4 w-4" />{t("incidents.comment_title")}
              </h3>
              <div className="flex gap-2">
                <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("incidents.comment_placeholder")} />
                <Button type="submit" disabled={!comment.trim() || commentMut.isPending}>
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </Can>
        </div>

        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <h3 className="text-sm font-semibold mb-2">{t("incidents.suspects_title")} ({suspects.length})</h3>
            {suspects.length === 0 ? (
              <div className="text-xs text-slate-400">{t("incidents.no_suspects_hint")}</div>
            ) : (
              <ul className="space-y-2 text-sm">
                {suspects.map((s) => <SuspectCard key={s.id} s={s} />)}
              </ul>
            )}
          </div>

          {incident.ciId && (
            <div className="bg-slate-50 border border-slate-200 rounded-md p-4 text-xs space-y-1">
              <div className="font-semibold text-slate-700">{t("incidents.ci_source")}</div>
              <div>ID: <span className="font-mono">{incident.ciId}</span></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SuspectCard({ s }: { s: IncidentSuspect }) {
  const { t } = useTranslation();
  const ciRoute = routeForType(s.ciResourceType);
  const scoreClass =
    s.score >= 80 ? "bg-red-100 text-red-800" :
    s.score >= 50 ? "bg-amber-100 text-amber-800" :
    "bg-slate-100 text-slate-700";
  return (
    <li className="border border-slate-200 rounded-md p-2 hover:bg-slate-50">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          {ciRoute ? (
            <Link to={`/inventory/${ciRoute}/${s.ciId}`} className="font-medium text-blue-600 hover:underline truncate block">
              {s.ciCode} — {s.ciName}
            </Link>
          ) : (
            <span className="font-medium text-slate-900 truncate">{s.ciCode} — {s.ciName}</span>
          )}
          <div className="text-[11px] text-slate-500">
            {s.ciResourceType} · depth {s.depth} · rule {s.ruleCode}
          </div>
          {s.reason && <div className="text-[11px] text-slate-600 mt-0.5">{s.reason}</div>}
        </div>
        <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${scoreClass}`}>
          {s.score}
        </span>
      </div>
      {s.runbookId && (
        <Link
          to={`/runbooks/${s.runbookId}`}
          className="mt-1 text-xs text-blue-600 hover:underline inline-flex items-center gap-1"
        >
          <BookOpen className="h-3 w-3" /> {t("incidents.view_suggested_runbook")}
        </Link>
      )}
    </li>
  );
}
