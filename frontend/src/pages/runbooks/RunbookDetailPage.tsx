import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Edit, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Can } from "@/components/auth/Can";
import { useRunbookDetail } from "@/hooks/useRunbooks";

export function RunbookDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: r, isLoading, error } = useRunbookDetail(id ? Number(id) : undefined);

  if (isLoading) return <div className="text-sm text-slate-500">{t("common.loading")}</div>;
  if (error) return <Alert variant="destructive">{String(error)}</Alert>;
  if (!r) return null;

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate("/runbooks")}>
            <ArrowLeft className="h-4 w-4 mr-1" />{t("common.back")}
          </Button>
          <BookOpen className="h-5 w-5 text-slate-500" />
          <h1 className="text-2xl font-bold text-slate-900">{r.title}</h1>
          <span className="text-sm font-mono text-slate-500">{r.code}</span>
        </div>
        <Can permission="runbook.write">
          <Button variant="outline" onClick={() => navigate(`/runbooks/${r.id}/edit`)}>
            <Edit className="h-4 w-4 mr-1" />{t("common.edit")}
          </Button>
        </Can>
      </div>

      <div className="flex flex-wrap gap-2 items-center text-sm">
        {r.appliesToResourceType && (
          <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700">
            {t("runbooks.applies_to_label")} {r.appliesToResourceType}
          </span>
        )}
        {r.tags.map((tag) => (
          <span key={tag} className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700">{tag}</span>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-md p-6">
        <pre className="text-sm whitespace-pre-wrap font-sans text-slate-800 leading-relaxed">{r.body}</pre>
      </div>

      <div className="text-xs text-slate-400">
        Updated: {new Date(r.updatedAt).toLocaleString()}
      </div>
    </div>
  );
}
