import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Alert } from "@/components/ui/Alert";
import { useToast } from "@/components/ui/Toaster";
import { AuditDetail } from "@/components/audit/AuditDetail";
import { useAuditEntityTypes, useAuditLogs, useAuditLogsByEntity } from "@/hooks/useAuditLogs";
import { auditApi } from "@/lib/api/audit";
import { AUDIT_ACTIONS, type AuditFilter, type AuditLog } from "@/types/audit";

export function AuditLogPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const presetEntityType = searchParams.get("entityType");
  const presetEntityId = searchParams.get("entityId");

  const [filter, setFilter] = useState<AuditFilter>({
    entityType: presetEntityType ?? undefined,
  });
  const [page, setPage] = useState(0);
  const [size] = useState(25);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [exporting, setExporting] = useState(false);

  const onExport = async () => {
    setExporting(true);
    try {
      const params: AuditFilter & { entityId?: string } = presetEntityType && presetEntityId
        ? { entityType: presetEntityType, entityId: presetEntityId }
        : filter;
      const blob = await auditApi.exportCsv(params);
      downloadBlob(blob, `audit-log-${new Date().toISOString().slice(0, 19).replace(/[:.]/g, "")}.csv`);
      toast.success(t("audit.export_done"));
    } catch (err) {
      toast.error(t("common.operation_failed"), err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  };

  const { data: types } = useAuditEntityTypes();
  const filterByEntity = !!presetEntityType && !!presetEntityId;
  const generalQuery = useAuditLogs(filter, page, size);
  const byEntityQuery = useAuditLogsByEntity(presetEntityType, presetEntityId, page, size);
  const query = filterByEntity ? byEntityQuery : generalQuery;

  const columns: Column<AuditLog>[] = [
    { key: "time", header: t("audit.time"), cell: (l) => formatTime(l.occurredAt), width: "12rem" },
    { key: "user", header: t("audit.user"), cell: (l) => l.username ?? `#${l.userId}`, width: "10rem" },
    { key: "action", header: t("audit.action"), cell: (l) => <Badge>{l.action}</Badge>, width: "8rem" },
    { key: "entity", header: t("audit.entity"), cell: (l) => `${l.entityType ?? "—"} #${l.entityId ?? "—"}` },
    { key: "ip", header: "IP", cell: (l) => l.ipAddress ?? "—", width: "8rem" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.audit")}</h1>
        <Button variant="outline" onClick={onExport} disabled={exporting}>
          <Download className="h-4 w-4 mr-1" />
          {t("audit.export")}
        </Button>
      </div>

      {filterByEntity && (
        <Alert variant="info">
          {t("audit.filtered_by_entity", { type: presetEntityType, id: presetEntityId })}
        </Alert>
      )}

      {!filterByEntity && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div className="space-y-1">
            <Label>{t("audit.from")}</Label>
            <Input type="datetime-local" value={filter.from?.slice(0, 16) ?? ""}
                   onChange={(e) => setFilter({ ...filter, from: e.target.value ? `${e.target.value}:00Z` : undefined })} />
          </div>
          <div className="space-y-1">
            <Label>{t("audit.to")}</Label>
            <Input type="datetime-local" value={filter.to?.slice(0, 16) ?? ""}
                   onChange={(e) => setFilter({ ...filter, to: e.target.value ? `${e.target.value}:00Z` : undefined })} />
          </div>
          <div className="space-y-1">
            <Label>{t("audit.entity_type")}</Label>
            <select className="flex h-10 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    value={filter.entityType ?? ""}
                    onChange={(e) => setFilter({ ...filter, entityType: e.target.value || undefined })}>
              <option value="">{t("common.all")}</option>
              {(types ?? []).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label>{t("audit.action")}</Label>
            <select className="flex h-10 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    value={filter.action ?? ""}
                    onChange={(e) => setFilter({ ...filter, action: e.target.value || undefined })}>
              <option value="">{t("common.all")}</option>
              {AUDIT_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label>User ID</Label>
            <Input type="number"
                   value={filter.userId ?? ""}
                   onChange={(e) => setFilter({ ...filter, userId: e.target.value ? Number(e.target.value) : undefined })} />
          </div>
        </div>
      )}

      <DataTable<AuditLog>
        data={query.data?.content ?? []}
        columns={columns}
        rowKey={(l) => l.id}
        loading={query.isLoading}
        onRowClick={(l) => setSelected(l)}
      />

      {query.data && (
        <Pagination
          page={query.data.page}
          totalPages={query.data.totalPages}
          totalElements={query.data.totalElements}
          onPageChange={setPage}
        />
      )}

      {selected && <AuditDetail log={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
      {children}
    </span>
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function Spacer() {
  // helper to satisfy unused import lint pattern in some configs
  return null;
}
void Spacer;
