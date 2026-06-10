import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search as SearchIcon, BookOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { useDeleteRunbook, useRunbookList } from "@/hooks/useRunbooks";
import type { Runbook } from "@/types/runbook";

export function RunbookListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useRunbookList(search || undefined, undefined, page, 25);
  const deleteMut = useDeleteRunbook();

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(q);
    setPage(0);
  };

  // Live-search: tự update search sau 350ms khi user dừng gõ.
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(q);
      setPage(0);
    }, 350);
    return () => clearTimeout(id);
  }, [q]);

  const onDelete = async (r: Runbook) => {
    if (!confirm(t("common.confirm_delete", { name: r.title }))) return;
    try {
      await deleteMut.mutateAsync(r.id);
      toast.success(t("common.deleted"), r.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<Runbook>[] = [
    {
      key: "icon", header: "", width: "2.5rem",
      cell: () => <BookOpen className="h-4 w-4 text-slate-500" />,
    },
    { key: "code", header: t("runbooks.col_code"), cell: (r) => <span className="font-mono text-xs">{r.code}</span>, width: "12rem" },
    { key: "title", header: t("runbooks.col_title"), cell: (r) => r.title },
    {
      key: "rt", header: t("runbooks.col_resource_type"), width: "10rem",
      cell: (r) => r.appliesToResourceType
        ? <span className="text-xs px-2 py-0.5 rounded bg-slate-100">{r.appliesToResourceType}</span>
        : <span className="text-xs text-slate-400">—</span>,
    },
    {
      key: "tags", header: "Tags", width: "12rem",
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.tags.map((t) => (
            <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">{t}</span>
          ))}
        </div>
      ),
    },
    {
      key: "actions", header: "", width: "5rem",
      cell: (r) => (
        <Can permission="runbook.delete">
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(r); }}>
            <Trash2 className="h-3 w-3 text-red-600" />
          </Button>
        </Can>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("runbooks.title")}</h1>
        <Can permission="runbook.write">
          <Button onClick={() => navigate("/runbooks/new")}>
            <Plus className="h-4 w-4 mr-1" />{t("common.create")}
          </Button>
        </Can>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("runbooks.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<Runbook>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(r) => r.id}
        loading={isLoading}
        onRowClick={(r) => navigate(`/runbooks/${r.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}
