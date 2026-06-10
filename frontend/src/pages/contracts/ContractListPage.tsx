import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search as SearchIcon, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { useContractList, useDeleteContract } from "@/hooks/useContracts";
import type { Contract, ContractSearchFilter } from "@/types/contract";

const STATUS_COLOR: Record<string, string> = {
  ACTIVE:     "bg-emerald-100 text-emerald-800",
  DRAFT:      "bg-slate-100 text-slate-700",
  EXPIRED:    "bg-red-100 text-red-800",
  TERMINATED: "bg-amber-100 text-amber-800",
};

function expiryBadge(days: number) {
  if (days < 0) return "bg-red-100 text-red-800";
  if (days <= 30) return "bg-amber-100 text-amber-800";
  if (days <= 90) return "bg-yellow-100 text-yellow-800";
  return "bg-emerald-100 text-emerald-800";
}

export function ContractListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<ContractSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useContractList(filter, page, 25, "endDate,asc");
  const deleteMut = useDeleteContract();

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

  const onDelete = async (c: Contract) => {
    if (!confirm(t("common.confirm_delete", { name: c.title }))) return;
    try {
      await deleteMut.mutateAsync(c.id);
      toast.success(t("common.deleted"), c.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<Contract>[] = [
    { key: "code", header: t("servers.code"), cell: (c) => <span className="font-medium">{c.code}</span>, width: "8rem" },
    { key: "title", header: t("contracts.col_title"), cell: (c) => c.title },
    { key: "vendor", header: "Vendor", cell: (c) => c.vendor, width: "10rem" },
    { key: "type", header: t("contracts.col_type"), cell: (c) => c.contractType, width: "8rem" },
    {
      key: "status", header: t("contracts.col_status"), width: "8rem",
      cell: (c) => (
        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${STATUS_COLOR[c.status] ?? ""}`}>
          {c.status}
        </span>
      ),
    },
    { key: "endDate", header: t("contracts.col_end_date"), cell: (c) => c.endDate, width: "7rem" },
    {
      key: "expiry", header: t("contracts.col_days_left"), width: "7rem",
      cell: (c) => (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${expiryBadge(c.daysUntilExpiry)}`}>
          {c.daysUntilExpiry < 0 && <AlertTriangle className="h-3 w-3" />}
          {c.daysUntilExpiry < 0 ? t("contracts.expired_badge") : `${c.daysUntilExpiry}d`}
        </span>
      ),
    },
    {
      key: "actions", header: "", width: "5rem",
      cell: (c) => (
        <Can permission="contract.delete">
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onDelete(c); }}>
            <Trash2 className="h-3 w-3 text-red-600" />
          </Button>
        </Can>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("contracts.title")}</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setFilter({ ...filter, expiringWithinDays: filter.expiringWithinDays ? undefined : 60 })}
          >
            {filter.expiringWithinDays ? t("contracts.filter_all") : t("contracts.expiring_soon_60d")}
          </Button>
          <Can permission="contract.write">
            <Button onClick={() => navigate("/contracts/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("contracts.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<Contract>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(c) => c.id}
        loading={isLoading}
        onRowClick={(c) => navigate(`/contracts/${c.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}
