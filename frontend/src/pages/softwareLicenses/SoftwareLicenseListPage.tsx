import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search as SearchIcon, Trash2, AlertTriangle, Upload, Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { useSoftwareLicenseList, useDeleteSoftwareLicense } from "@/hooks/useSoftwareLicenses";
import { softwareLicenseApi } from "@/lib/api/softwareLicenses";
import type { CiSoftwareLicense, CiSearchFilter } from "@/types/inventory";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function SoftwareLicenseListPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<CiSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useSoftwareLicenseList(filter, page, 25, "expiryDate,asc");
  const deleteMut = useDeleteSoftwareLicense();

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
    const blob = await softwareLicenseApi.exportFile(filter, i18n.language as "vi" | "en");
    downloadBlob(blob, `software-licenses-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const onDelete = async (l: CiSoftwareLicense) => {
    if (!confirm(t("common.confirm_delete", { name: l.product }))) return;
    try {
      await deleteMut.mutateAsync(l.id);
      toast.success(t("common.deleted"), l.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<CiSoftwareLicense>[] = [
    { key: "code", header: t("servers.code"), cell: (l) => <span className="font-medium">{l.code}</span>, width: "10rem" },
    { key: "product", header: t("software_licenses.col_product"), cell: (l) => l.product },
    { key: "type", header: t("software_licenses.col_type"), cell: (l) => l.licenseType, width: "8rem" },
    {
      key: "seats", header: "Seats", width: "8rem",
      cell: (l) => l.seatsTotal == null ? "—" :
        <span>{l.seatsUsed ?? 0}/{l.seatsTotal}{l.seatsAvailable != null && <span className="text-slate-400 ml-1">({l.seatsAvailable} free)</span>}</span>,
    },
    {
      key: "expiry", header: t("software_licenses.col_expiry"), width: "12rem",
      cell: (l) => {
        if (!l.expiryDate) return "—";
        const d = l.daysUntilExpiry;
        return (
          <span className="inline-flex items-center gap-1">
            <span className="tabular-nums">{l.expiryDate}</span>
            {d != null && d < 30 && <AlertTriangle className="h-3 w-3 text-amber-600" />}
          </span>
        );
      },
    },
    {
      key: "actions", header: "", width: "6rem",
      cell: (l) => (
        <div className="flex gap-1">
          <Can permission="ci.write">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/inventory/software-licenses/${l.id}/edit`); }}>
              {t("common.edit")}
            </Button>
          </Can>
          <Can permission="ci.delete">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(l); }}>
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
        <h1 className="text-2xl font-bold text-slate-900">{t("software_licenses.title")}</h1>
        <div className="flex gap-2">
          <Can permission="ci.import">
            <Button variant="outline" onClick={() => navigate("/inventory/software-licenses/import")}>
              <Upload className="h-4 w-4 mr-1" />{t("servers.import")}
            </Button>
          </Can>
          <Can permission="ci.export">
            <Button variant="outline" onClick={onExport}>
              <Download className="h-4 w-4 mr-1" />{t("servers.export")}
            </Button>
          </Can>
          <Can permission="ci.write">
            <Button onClick={() => navigate("/inventory/software-licenses/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("software_licenses.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<CiSoftwareLicense>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(l) => l.id}
        loading={isLoading}
        onRowClick={(l) => navigate(`/inventory/software-licenses/${l.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}
