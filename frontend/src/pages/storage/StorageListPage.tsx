import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search as SearchIcon, Trash2, Upload, Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { useStorageList, useDeleteStorage } from "@/hooks/useStorage";
import { storageApi } from "@/lib/api/storage";
import type { CiStorage, CiSearchFilter } from "@/types/inventory";

function usagePct(used?: number, total?: number) {
  if (used == null || total == null || total === 0) return null;
  return Math.round((used / total) * 100);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function StorageListPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<CiSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useStorageList(filter, page, 25, "updatedAt,desc");
  const deleteMut = useDeleteStorage();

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
    const blob = await storageApi.exportFile(filter, i18n.language as "vi" | "en");
    downloadBlob(blob, `storage-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const onDelete = async (s: CiStorage) => {
    if (!confirm(t("common.confirm_delete", { name: s.name }))) return;
    try {
      await deleteMut.mutateAsync(s.id);
      toast.success(t("common.deleted"), s.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<CiStorage>[] = [
    { key: "code", header: t("servers.code"), cell: (s) => <span className="font-medium">{s.code}</span>, width: "10rem" },
    { key: "name", header: t("common.field.name"), cell: (s) => s.name },
    { key: "type", header: t("common.field.type"), cell: (s) => s.storageType, width: "8rem" },
    { key: "vendor", header: "Vendor", cell: (s) => s.vendor ?? "—", width: "10rem" },
    { key: "capacity", header: t("storage.col_capacity_tb"), cell: (s) => s.capacityTb ?? "—", width: "10rem" },
    {
      key: "usage", header: t("storage.col_usage"), width: "10rem",
      cell: (s) => {
        const p = usagePct(s.usedTb, s.capacityTb);
        if (p == null) return "—";
        const color = p > 90 ? "bg-red-500" : p > 75 ? "bg-amber-500" : "bg-emerald-500";
        return (
          <div className="flex items-center gap-2">
            <div className="h-2 flex-1 bg-slate-200 rounded">
              <div className={`h-full ${color} rounded`} style={{ width: `${p}%` }} />
            </div>
            <span className="text-xs tabular-nums w-10 text-right">{p}%</span>
          </div>
        );
      },
    },
    {
      key: "actions", header: "", width: "6rem",
      cell: (s) => (
        <div className="flex gap-1">
          <Can permission="ci.write">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/inventory/storage/${s.id}/edit`); }}>
              {t("common.edit")}
            </Button>
          </Can>
          <Can permission="ci.delete">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(s); }}>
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
        <h1 className="text-2xl font-bold text-slate-900">{t("storage.title")}</h1>
        <div className="flex gap-2">
          <Can permission="ci.import">
            <Button variant="outline" onClick={() => navigate("/inventory/storage/import")}>
              <Upload className="h-4 w-4 mr-1" />{t("servers.import")}
            </Button>
          </Can>
          <Can permission="ci.export">
            <Button variant="outline" onClick={onExport}>
              <Download className="h-4 w-4 mr-1" />{t("servers.export")}
            </Button>
          </Can>
          <Can permission="ci.write">
            <Button onClick={() => navigate("/inventory/storage/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("storage.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<CiStorage>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(s) => s.id}
        loading={isLoading}
        onRowClick={(s) => navigate(`/inventory/storage/${s.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}
