import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search as SearchIcon, Trash2, AlertTriangle, ShieldCheck, Upload, Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { Can } from "@/components/auth/Can";
import { useSslCertificateList, useDeleteSslCertificate } from "@/hooks/useSslCertificates";
import { sslCertificateApi } from "@/lib/api/sslCertificates";
import type { CiSslCertificate, CiSearchFilter } from "@/types/inventory";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function ExpiryBadge({ days }: { days?: number }) {
  const { t } = useTranslation();
  if (days == null) return <span className="text-slate-400">—</span>;
  if (days < 0) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-700">
      <AlertTriangle className="h-3 w-3" /> {t("ssl_certificates.expired_days_ago_short", { days: Math.abs(days) })}
    </span>
  );
  if (days <= 30) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800">
      <AlertTriangle className="h-3 w-3" /> {t("ssl_certificates.expires_in_days_short", { days })}
    </span>
  );
  if (days <= 60) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-yellow-100 text-yellow-800">
      {t("ssl_certificates.expires_in_days_short", { days })}
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-700">
      <ShieldCheck className="h-3 w-3" /> {days}d
    </span>
  );
}

export function SslCertificateListPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<CiSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useSslCertificateList(filter, page, 25, "validTo,asc");
  const deleteMut = useDeleteSslCertificate();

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
    const blob = await sslCertificateApi.exportFile(filter, i18n.language as "vi" | "en");
    downloadBlob(blob, `ssl-certificates-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const onDelete = async (s: CiSslCertificate) => {
    if (!confirm(t("common.confirm_delete", { name: s.commonName }))) return;
    try {
      await deleteMut.mutateAsync(s.id);
      toast.success(t("common.deleted"), s.code);
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    }
  };

  const columns: Column<CiSslCertificate>[] = [
    { key: "code", header: t("servers.code"), cell: (s) => <span className="font-medium">{s.code}</span>, width: "10rem" },
    { key: "cn", header: "Common Name", cell: (s) => s.commonName },
    { key: "issuer", header: "Issuer", cell: (s) => s.issuer ?? "—", width: "12rem" },
    { key: "validTo", header: t("ssl_certificates.col_valid_to"), cell: (s) => s.validTo, width: "10rem" },
    { key: "days", header: t("ssl_certificates.col_days_left"), cell: (s) => <ExpiryBadge days={s.daysUntilExpiry} />, width: "10rem" },
    { key: "renew", header: "Auto-renew", cell: (s) => (s.autoRenew ? "✓" : "—"), width: "6rem" },
    {
      key: "actions", header: "", width: "6rem",
      cell: (s) => (
        <div className="flex gap-1">
          <Can permission="ci.write">
            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/inventory/ssl-certificates/${s.id}/edit`); }}>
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
        <h1 className="text-2xl font-bold text-slate-900">{t("ssl_certificates.title")}</h1>
        <div className="flex gap-2">
          <Can permission="ci.import">
            <Button variant="outline" onClick={() => navigate("/inventory/ssl-certificates/import")}>
              <Upload className="h-4 w-4 mr-1" />{t("servers.import")}
            </Button>
          </Can>
          <Can permission="ci.export">
            <Button variant="outline" onClick={onExport}>
              <Download className="h-4 w-4 mr-1" />{t("servers.export")}
            </Button>
          </Can>
          <Can permission="ci.write">
            <Button onClick={() => navigate("/inventory/ssl-certificates/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ssl_certificates.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<CiSslCertificate>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(s) => s.id}
        loading={isLoading}
        onRowClick={(s) => navigate(`/inventory/ssl-certificates/${s.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}
