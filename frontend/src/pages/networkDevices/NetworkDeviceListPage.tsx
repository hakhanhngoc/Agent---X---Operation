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
import { useNetworkDeviceList, useDeleteNetworkDevice } from "@/hooks/useNetworkDevices";
import { networkDeviceApi } from "@/lib/api/networkDevices";
import type { CiNetworkDevice, CiSearchFilter } from "@/types/inventory";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function NetworkDeviceListPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<CiSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useNetworkDeviceList(filter, page, 25, "updatedAt,desc");
  const deleteMut = useDeleteNetworkDevice();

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
    const blob = await networkDeviceApi.exportFile(filter, i18n.language as "vi" | "en");
    downloadBlob(blob, `network-devices-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const onDelete = async (d: CiNetworkDevice) => {
    if (!confirm(t("common.confirm_delete", { name: d.name }))) return;
    try {
      await deleteMut.mutateAsync(d.id);
      toast.success(t("common.deleted"), d.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<CiNetworkDevice>[] = [
    { key: "code", header: t("servers.code"), cell: (d) => <span className="text-slate-900 font-medium">{d.code}</span>, width: "10rem" },
    { key: "name", header: t("common.field.name"), cell: (d) => d.name },
    { key: "type", header: t("network_devices.col_type"), cell: (d) => d.deviceType, width: "10rem" },
    { key: "vendor", header: "Vendor", cell: (d) => d.vendor ?? "—", width: "10rem" },
    { key: "mgmtIp", header: "Mgmt IP", cell: (d) => d.mgmtIp ?? "—", width: "10rem" },
    { key: "ports", header: "Ports", cell: (d) => d.portCount ?? "—", width: "5rem" },
    {
      key: "actions", header: "", width: "6rem",
      cell: (d) => (
        <div className="flex gap-1">
          <Can permission="ci.write">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/inventory/network-devices/${d.id}/edit`); }}>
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
        <h1 className="text-2xl font-bold text-slate-900">{t("network_devices.title")}</h1>
        <div className="flex gap-2">
          <Can permission="ci.import">
            <Button variant="outline" onClick={() => navigate("/inventory/network-devices/import")}>
              <Upload className="h-4 w-4 mr-1" />{t("servers.import")}
            </Button>
          </Can>
          <Can permission="ci.export">
            <Button variant="outline" onClick={onExport}>
              <Download className="h-4 w-4 mr-1" />{t("servers.export")}
            </Button>
          </Can>
          <Can permission="ci.write">
            <Button onClick={() => navigate("/inventory/network-devices/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("network_devices.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<CiNetworkDevice>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(d) => d.id}
        loading={isLoading}
        onRowClick={(d) => navigate(`/inventory/network-devices/${d.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}
