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
import { useApplicationList, useDeleteApplication } from "@/hooks/useApplications";
import { applicationApi } from "@/lib/api/applications";
import type { CiApplication, CiSearchFilter } from "@/types/inventory";

export function ApplicationListPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<CiSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useApplicationList(filter, page, 25, "updatedAt,desc");
  const deleteMut = useDeleteApplication();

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
    const blob = await applicationApi.exportFile(filter, i18n.language as "vi" | "en");
    download(blob, `applications-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const onDelete = async (a: CiApplication) => {
    if (!confirm(t("applications.confirm_delete", { name: a.name }))) return;
    try {
      await deleteMut.mutateAsync(a.id);
      toast.success(t("common.deleted"), a.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<CiApplication>[] = [
    { key: "code", header: t("applications.code"), cell: (a) => <Link to={`/inventory/applications/${a.id}`} className="text-slate-900 font-medium hover:underline">{a.code}</Link>, width: "10rem" },
    { key: "name", header: t("applications.name"), cell: (a) => a.name },
    { key: "type", header: t("applications.app_type"), cell: (a) => a.appType ?? "—", width: "10rem" },
    { key: "version", header: t("applications.version"), cell: (a) => a.version ?? "—", width: "8rem" },
    { key: "env", header: t("servers.environment"), cell: (a) => a.environment ?? "—", width: "8rem" },
    {
      key: "actions", header: "", width: "6rem",
      cell: (a) => (
        <div className="flex gap-1">
          <Can permission="ci.write">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/inventory/applications/${a.id}/edit`); }}>
              {t("common.edit")}
            </Button>
          </Can>
          <Can permission="ci.delete">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(a); }}>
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
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.applications")}</h1>
        <div className="flex gap-2">
          <Can permission="ci.import">
            <Button variant="outline" onClick={() => navigate("/inventory/applications/import")}>
              <Upload className="h-4 w-4 mr-1" />{t("servers.import")}
            </Button>
          </Can>
          <Can permission="ci.export">
            <Button variant="outline" onClick={onExport}>
              <Download className="h-4 w-4 mr-1" />{t("servers.export")}
            </Button>
          </Can>
          <Can permission="ci.write">
            <Button onClick={() => navigate("/inventory/applications/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("applications.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<CiApplication>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(a) => a.id}
        loading={isLoading}
        onRowClick={(a) => navigate(`/inventory/applications/${a.id}`)}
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
