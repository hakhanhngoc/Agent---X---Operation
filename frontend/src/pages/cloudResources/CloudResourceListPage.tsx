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
import { useCloudResourceList, useDeleteCloudResource } from "@/hooks/useCloudResources";
import { cloudResourceApi } from "@/lib/api/cloudResources";
import type { CiCloudResource, CiSearchFilter } from "@/types/inventory";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const PROVIDER_COLORS: Record<string, string> = {
  AWS: "bg-orange-100 text-orange-800",
  AZURE: "bg-sky-100 text-sky-800",
  GCP: "bg-blue-100 text-blue-800",
  OCI: "bg-red-100 text-red-800",
  FPT_CLOUD: "bg-amber-100 text-amber-800",
  VIETTEL_CLOUD: "bg-emerald-100 text-emerald-800",
  VNG_CLOUD: "bg-purple-100 text-purple-800",
};

export function CloudResourceListPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<CiSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useCloudResourceList(filter, page, 25, "updatedAt,desc");
  const deleteMut = useDeleteCloudResource();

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
    const blob = await cloudResourceApi.exportFile(filter, i18n.language as "vi" | "en");
    downloadBlob(blob, `cloud-resources-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const onDelete = async (c: CiCloudResource) => {
    if (!confirm(t("common.confirm_delete", { name: c.name }))) return;
    try {
      await deleteMut.mutateAsync(c.id);
      toast.success(t("common.deleted"), c.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<CiCloudResource>[] = [
    { key: "code", header: t("servers.code"), cell: (c) => <span className="font-medium">{c.code}</span>, width: "10rem" },
    { key: "name", header: t("common.field.name"), cell: (c) => c.name },
    {
      key: "provider", header: "Cloud", width: "10rem",
      cell: (c) => (
        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${PROVIDER_COLORS[c.provider] ?? "bg-slate-100 text-slate-700"}`}>
          {c.provider}
        </span>
      ),
    },
    { key: "kind", header: t("cloud_resources.col_kind"), cell: (c) => c.resourceKind, width: "10rem" },
    { key: "region", header: "Region", cell: (c) => c.region ?? "—", width: "8rem" },
    { key: "state", header: "State", cell: (c) => c.state ?? "—", width: "8rem" },
    {
      key: "actions", header: "", width: "6rem",
      cell: (c) => (
        <div className="flex gap-1">
          <Can permission="ci.write">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/inventory/cloud-resources/${c.id}/edit`); }}>
              {t("common.edit")}
            </Button>
          </Can>
          <Can permission="ci.delete">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(c); }}>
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
        <h1 className="text-2xl font-bold text-slate-900">{t("cloud_resources.title")}</h1>
        <div className="flex gap-2">
          <Can permission="ci.import">
            <Button variant="outline" onClick={() => navigate("/inventory/cloud-resources/import")}>
              <Upload className="h-4 w-4 mr-1" />{t("servers.import")}
            </Button>
          </Can>
          <Can permission="ci.export">
            <Button variant="outline" onClick={onExport}>
              <Download className="h-4 w-4 mr-1" />{t("servers.export")}
            </Button>
          </Can>
          <Can permission="ci.write">
            <Button onClick={() => navigate("/inventory/cloud-resources/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("cloud_resources.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<CiCloudResource>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(c) => c.id}
        loading={isLoading}
        onRowClick={(c) => navigate(`/inventory/cloud-resources/${c.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}
