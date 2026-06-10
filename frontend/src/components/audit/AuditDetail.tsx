import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import type { AuditLog } from "@/types/audit";

export function AuditDetail({ log, onClose }: { log: AuditLog; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">
            Audit #{log.id} · {log.action}
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Row label={t("audit.time")} value={log.occurredAt} />
            <Row label="User" value={log.username ?? `id=${log.userId ?? "—"}`} />
            <Row label="Entity" value={`${log.entityType ?? "—"} / ${log.entityId ?? "—"}`} />
            <Row label="IP" value={log.ipAddress ?? "—"} />
            <Row label="Request ID" value={log.requestId ?? "—"} />
            <Row label="User Agent" value={log.userAgent ?? "—"} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Before</CardTitle></CardHeader>
              <CardContent>
                <JsonView value={log.beforeValue} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-sm">After</CardTitle></CardHeader>
              <CardContent>
                <JsonView value={log.afterValue} />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <span className="text-slate-500 min-w-[5rem]">{label}:</span>
      <span className="text-slate-900 break-all">{value}</span>
    </div>
  );
}

function JsonView({ value }: { value: Record<string, unknown> | null }) {
  if (value == null) return <p className="text-sm text-slate-400 italic">—</p>;
  return (
    <pre className="text-xs bg-slate-50 p-3 rounded overflow-auto max-h-96 font-mono">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}
