import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Trash2, Edit } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { useDeleteRcaRule, useRcaRuleList } from "@/hooks/useRcaRules";
import type { RcaRule } from "@/types/rcaRule";
import { useNavigate } from "react-router-dom";

const STRATEGY_COLOR: Record<string, string> = {
  SELF:       "bg-blue-100 text-blue-800",
  UPSTREAM:   "bg-amber-100 text-amber-800",
  DOWNSTREAM: "bg-violet-100 text-violet-800",
  TAG_MATCH:  "bg-emerald-100 text-emerald-800",
  SAME_DC:    "bg-slate-100 text-slate-700",
};

export function RcaRulesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: rules = [], error } = useRcaRuleList();
  const deleteMut = useDeleteRcaRule();
  const [filter, setFilter] = useState("");

  const filtered = rules.filter(r =>
    !filter || r.code.toLowerCase().includes(filter.toLowerCase())
        || r.name.toLowerCase().includes(filter.toLowerCase()));

  const onDelete = async (r: RcaRule) => {
    if (!confirm(t("common.confirm_delete", { name: r.code }))) return;
    try {
      await deleteMut.mutateAsync(r.id);
      toast.success(t("common.deleted"), r.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("rca.title")}</h1>
        <Button onClick={() => navigate("/settings/rca-rules/new")}>
          <Plus className="h-4 w-4 mr-1" />{t("common.create")}
        </Button>
      </div>
      <p className="text-sm text-slate-600">{t("rca.help")}</p>

      <input
        className="w-full max-w-md rounded-md border border-slate-300 px-3 py-1.5 text-sm"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder={t("rca.filter_placeholder")}
      />

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Code</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("rca.col_name")}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("rca.col_when")}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">Strategy</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Weight</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Priority</th>
              <th className="text-center px-3 py-2 font-medium text-slate-700">Enabled</th>
              <th className="px-3 py-2 w-24"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                <td className="px-3 py-2">
                  <div className="font-medium">{r.name}</div>
                  {r.description && <div className="text-xs text-slate-500">{r.description}</div>}
                </td>
                <td className="px-3 py-2 text-xs">
                  {r.whenEventType && <div>event: <span className="font-mono">{r.whenEventType}</span></div>}
                  {r.whenSeverity && <div>severity: {r.whenSeverity}</div>}
                  {r.whenResourceType && <div>resource: {r.whenResourceType}</div>}
                  {r.whenTag && <div>tag: {r.whenTag}</div>}
                </td>
                <td className="px-3 py-2">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${STRATEGY_COLOR[r.thenSuspectStrategy]}`}>
                    {r.thenSuspectStrategy}
                  </span>
                </td>
                <td className="px-3 py-2 text-center">{r.thenWeight}</td>
                <td className="px-3 py-2 text-center">{r.priority}</td>
                <td className="px-3 py-2 text-center">
                  {r.enabled
                    ? <span className="text-emerald-600">✓</span>
                    : <span className="text-slate-400">✗</span>}
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-1 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => navigate(`/settings/rca-rules/${r.id}/edit`)}>
                      <Edit className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onDelete(r)}>
                      <Trash2 className="h-3 w-3 text-red-600" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={8} className="text-center text-sm text-slate-400 py-6">{t("rca.no_rule")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
