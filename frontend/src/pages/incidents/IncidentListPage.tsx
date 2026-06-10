import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search as SearchIcon, AlertTriangle, AlertCircle, Info } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { Can } from "@/components/auth/Can";
import { useIncidentList } from "@/hooks/useIncidents";
import type { Incident, IncidentSearchFilter, IncidentSeverity, IncidentStatus } from "@/types/incident";

const STATUS_COLOR: Record<IncidentStatus, string> = {
  OPEN:          "bg-red-100 text-red-800",
  INVESTIGATING: "bg-amber-100 text-amber-800",
  RESOLVED:      "bg-emerald-100 text-emerald-800",
  CLOSED:        "bg-slate-100 text-slate-700",
};

function severityIcon(sev: IncidentSeverity) {
  if (sev === "ERROR") return <AlertCircle className="h-4 w-4 text-red-600" />;
  if (sev === "WARNING") return <AlertTriangle className="h-4 w-4 text-amber-600" />;
  return <Info className="h-4 w-4 text-blue-500" />;
}

export function IncidentListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<IncidentSearchFilter>({});
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useIncidentList(filter, page, 25, "openedAt,desc");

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

  const columns: Column<Incident>[] = [
    {
      key: "severity", header: "", width: "2.5rem",
      cell: (i) => severityIcon(i.severity),
    },
    { key: "code", header: t("incidents.col_code"), cell: (i) => <span className="font-mono text-xs">{i.code}</span>, width: "10rem" },
    { key: "title", header: t("incidents.col_title"), cell: (i) => i.title },
    { key: "source", header: t("incidents.col_source"), cell: (i) => i.source, width: "8rem" },
    {
      key: "status", header: t("incidents.col_status"), width: "9rem",
      cell: (i) => (
        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${STATUS_COLOR[i.status]}`}>
          {i.status}
        </span>
      ),
    },
    { key: "opened", header: t("incidents.col_opened_at"), cell: (i) => new Date(i.openedAt).toLocaleString(), width: "12rem" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("incidents.title")}</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setFilter({ ...filter, statuses: filter.statuses ? undefined : ["OPEN", "INVESTIGATING"] })}
          >
            {filter.statuses ? t("incidents.filter_all") : t("incidents.filter_open_only")}
          </Button>
          <Can permission="incident.write">
            <Button onClick={() => navigate("/incidents/new")}>
              <Plus className="h-4 w-4 mr-1" />{t("common.create")}
            </Button>
          </Can>
        </div>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("incidents.search_placeholder")} className="pl-9" />
        </div>
        <Button type="submit" variant="outline">{t("common.search")}</Button>
      </form>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <DataTable<Incident>
        data={data?.content ?? []}
        columns={columns}
        rowKey={(i) => i.id}
        loading={isLoading}
        onRowClick={(i) => navigate(`/incidents/${i.id}`)}
      />

      {data && (
        <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={setPage} />
      )}
    </div>
  );
}
