import { useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, CheckCircle2, XCircle, AlertTriangle, Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import {
  useApplyBatch, useApplyFinding, useIgnoreFinding,
  useSessionDetail, useSessionFindings
} from "@/hooks/useDiscovery";
import type { DiscoveryFinding, MatchStatus, SessionStatus } from "@/types/discovery";

function statusBadge(s: SessionStatus): string {
  switch (s) {
    case "COMPLETED": return "bg-emerald-100 text-emerald-800";
    case "RUNNING": return "bg-amber-100 text-amber-800";
    case "FAILED": return "bg-red-100 text-red-800";
    default: return "bg-slate-100 text-slate-700";
  }
}

function matchBadge(s: MatchStatus): string {
  switch (s) {
    case "NEW": return "bg-blue-100 text-blue-800";
    case "MATCHED": return "bg-emerald-100 text-emerald-800";
    case "CONFLICTING": return "bg-amber-100 text-amber-800";
    case "IGNORED": return "bg-slate-100 text-slate-500";
  }
}

export function DiscoveryDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const numericId = id ? Number(id) : undefined;
  const navigate = useNavigate();
  const toast = useToast();
  const { data: session, error: sErr } = useSessionDetail(numericId);
  const { data: findings = [], error: fErr } = useSessionFindings(numericId);
  const applyOne = useApplyFinding();
  const applyBatch = useApplyBatch();
  const ignoreMut = useIgnoreFinding();

  const [selected, setSelected] = useState<Set<number>>(new Set());

  const selectable = useMemo(
    () => findings.filter((f) => !f.applied && f.matchStatus !== "IGNORED"),
    [findings]
  );

  const toggle = (id: number) => {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === selectable.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(selectable.map((f) => f.id)));
    }
  };

  const doApply = async (f: DiscoveryFinding) => {
    try {
      const r = await applyOne.mutateAsync(f.id);
      toast.success(t("discovery.applied"), r.action);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const doApplyBatch = async () => {
    if (selected.size === 0) return;
    try {
      const r = await applyBatch.mutateAsync([...selected]);
      toast.success(t("discovery.batch_applied"),
          `Created ${r.created} · Updated ${r.updated} · Skipped ${r.skipped}`);
      setSelected(new Set());
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const doIgnore = async (f: DiscoveryFinding) => {
    try {
      await ignoreMut.mutateAsync(f.id);
      toast.success(t("discovery.ignored"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  if (sErr) return <Alert variant="destructive">{String(sErr)}</Alert>;
  if (fErr) return <Alert variant="destructive">{String(fErr)}</Alert>;
  if (!session) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate("/discovery")}>
            <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">{session.name}</h1>
          <span className="text-sm font-mono text-slate-500">{session.probeType}</span>
        </div>
        <Can permission="discovery.apply">
          <Button onClick={doApplyBatch} disabled={selected.size === 0 || applyBatch.isPending}>
            <Check className="h-4 w-4 mr-1" />Apply ({selected.size})
          </Button>
        </Can>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`inline-flex items-center px-2 py-0.5 rounded ${statusBadge(session.status)}`}>
          {session.status === "RUNNING" && <RefreshCw className="h-3 w-3 mr-1 animate-spin" />}
          {session.status}
        </span>
        {session.targetScope && <span className="text-slate-600">Target: <code className="font-mono">{session.targetScope}</code></span>}
        {session.summary?.total != null && (
          <>
            <span className="text-slate-500">{t("discovery.summary_total")}: <b>{String(session.summary.total)}</b></span>
            <span className="text-slate-500">{t("discovery.summary_new")}: <b className="text-blue-700">{String(session.summary.new)}</b></span>
            <span className="text-slate-500">{t("discovery.summary_matched")}: <b className="text-emerald-700">{String(session.summary.matched)}</b></span>
            {Number(session.summary.conflicting) > 0 && (
              <span className="text-slate-500">{t("discovery.summary_conflicting")}: <b className="text-amber-700">{String(session.summary.conflicting)}</b></span>
            )}
          </>
        )}
        {session.startedAt && <span className="text-xs text-slate-400">{t("discovery.start_scan")}: {new Date(session.startedAt).toLocaleString()}</span>}
      </div>

      {session.errorMessage && (
        <Alert variant="destructive">{session.errorMessage}</Alert>
      )}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-3 py-2 w-8">
                <input
                  type="checkbox"
                  checked={selected.size > 0 && selected.size === selectable.length}
                  onChange={toggleAll}
                />
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Hostname</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">IP</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Serial</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Vendor/Model</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Match</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Applied</th>
              <th className="px-3 py-2 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {findings.map((f) => (
              <tr key={f.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={selected.has(f.id)}
                    onChange={() => toggle(f.id)}
                    disabled={f.applied || f.matchStatus === "IGNORED"}
                  />
                </td>
                <td className="px-3 py-2">
                  <div className="font-medium">{f.hostname ?? "—"}</div>
                  {f.fqdn && <div className="text-[10px] text-slate-500">{f.fqdn}</div>}
                </td>
                <td className="px-3 py-2 text-xs font-mono">{f.ip ?? "—"}</td>
                <td className="px-3 py-2 text-xs font-mono">{f.serialNumber ?? "—"}</td>
                <td className="px-3 py-2 text-xs">{f.vendor ?? "—"}{f.model && ` / ${f.model}`}</td>
                <td className="px-3 py-2 text-center">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs ${matchBadge(f.matchStatus)}`}>
                    {f.matchStatus === "CONFLICTING" && <AlertTriangle className="h-3 w-3 mr-1" />}
                    {f.matchStatus}
                  </span>
                  {f.matchedCiId && (
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      <Link to={`/inventory/servers/${f.matchedCiId}`} className="text-blue-600 hover:underline">
                        → CI #{f.matchedCiId}
                      </Link>
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 text-center">
                  {f.applied
                    ? <span className="text-xs text-emerald-700"><CheckCircle2 className="h-3 w-3 inline" /> {f.applyAction}</span>
                    : <span className="text-xs text-slate-400">—</span>}
                </td>
                <td className="px-3 py-2 text-right">
                  {!f.applied && f.matchStatus !== "IGNORED" && (
                    <Can permission="discovery.apply">
                      <Button size="sm" variant="ghost" onClick={() => doApply(f)}>
                        <Check className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => doIgnore(f)}>
                        <XCircle className="h-3 w-3 text-slate-500" />
                      </Button>
                    </Can>
                  )}
                </td>
              </tr>
            ))}
            {findings.length === 0 && (
              <tr><td colSpan={8} className="text-center text-sm text-slate-400 py-6">{t("discovery.no_finding")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
