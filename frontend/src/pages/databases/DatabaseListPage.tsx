import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Upload, Download, Search as SearchIcon, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { useDatabaseList, useDeleteDatabase } from "@/hooks/useDatabases";
import { databaseApi } from "@/lib/api/databases";
import type { CiDatabase, CiSearchFilter } from "@/types/inventory";

export function DatabaseListPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<CiSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useDatabaseList(filter, page, 25, "updatedAt,desc");
  const deleteMut = useDeleteDatabase();

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setFilter({ ...filter, q: q || undefined });
    setPage(0);
  };

  // Live-search: tự update filter sau 350ms khi user dừng gõ.
  useEffect(() => {
    const id = setTimeout(() => {
      setFilter((f) => ({ ...f, q: q || undefined }));
      setPage(0);
    }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const onExport = async () => {
    const blob = await databaseApi.exportFile(filter, i18n.language as "vi" | "en");
    download(blob, `databases-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const onDelete = async (d: CiDatabase) => {
    if (!confirm(t("databases.confirm_delete", { name: d.name }))) return;
    try {
      await deleteMut.mutateAsync(d.id);
      toast.success(t("common.deleted"), d.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<CiDatabase>[] = [
    { key: "code", header: t("databases.code"), cell: (d) => <Link to={`/inventory/databases/${d.id}`} className="text-slate-900 font-medium hover:underline">{d.code}</Link>, width: "10rem" },
    { key: "name", header: t("databases.name"), cell: (d) => d.name },
    { key: "engine", header: t("databases.engine"), cell: (d) => `${d.engine} ${d.engineVersion ?? ""}`, width: "12rem" },
    { key: "env", header: t("servers.environment"), cell: (d) => d.environment ?? "—", width: "8rem" },
    { key: "host", header: "Host", cell: (d) => d.host ?? "—", width: "12rem" },
    {
      key: "actions", header: "", width: "6rem",
      cell: (d) => (
        <div className="flex gap-1">
          <Can permission="ci.write">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/inventory/databases/${d.id}/edit`); }}>
              {t("common.edit")}
            </Button>
          </Can>
          <Can permission="ci.delete">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(d); }}>
              <Trash2 className="h-3 w-3 text-red-600" />
            </Button>
          </Can>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.databases")}</h1>
        <div className="flex gap-2">
          <Can permission="ci.import">
            <Button variant="outline" onClick={() => navigate("/inventory/databases/import")}>
              <Upload className="h-4 w-4 mr-1" />{t("servers.import")}
            </Button>
          </Can>
          <Can permission="ci.export">
            <Button variant="outline" onClick={onExport}>
              <Download className="h-4 w-4 mr-1" />{t("servers.export")}
            </Button>
          </Can>
          <Can permission="ci.write">
            <Button onClick={() => navigate("/inventory/databases/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("databases.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<CiDatabase>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(d) => d.id}
        loading={isLoading}
        onRowClick={(d) => navigate(`/inventory/databases/${d.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
