import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Pagination } from "@/components/ui/Pagination";
import { useInbox, useMarkAllRead, useMarkRead } from "@/hooks/useNotifications";

function severityClass(sev: string) {
  if (sev === "ERROR") return "border-l-red-500 bg-red-50/40";
  if (sev === "WARNING") return "border-l-amber-500 bg-amber-50/40";
  return "border-l-blue-400 bg-white";
}

export function InboxPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useInbox(page, 25);
  const markAll = useMarkAllRead();
  const markOne = useMarkRead();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{t("notifications.title")}</h1>
        <Button variant="outline" onClick={() => markAll.mutate()}>
          <CheckCheck className="h-4 w-4 mr-1" />
          {t("notifications.mark_all_read")}
        </Button>
      </div>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      {isLoading ? (
        <div className="text-sm text-slate-500">{t("common.loading")}</div>
      ) : !data || data.content.length === 0 ? (
        <div className="text-sm text-slate-500 py-12 text-center border border-dashed rounded-md">
          {t("notifications.empty")}
        </div>
      ) : (
        <div className="space-y-2">
          {data.content.map((item) => (
            <div
              key={item.deliveryId}
              className={`border border-slate-200 border-l-4 rounded-md p-3 ${severityClass(item.severity)} ${item.readAt ? "" : "ring-1 ring-blue-100"}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{item.subject}</span>
                    <span className="text-[10px] uppercase tracking-wide text-slate-500 border border-slate-300 rounded px-1 py-0.5">
                      {item.eventType}
                    </span>
                    {!item.readAt && (
                      <span className="text-[10px] bg-blue-100 text-blue-700 rounded px-1.5 py-0.5">
                        {t("notifications.unread")}
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-slate-700 whitespace-pre-line mt-1">{item.body}</div>
                  <div className="text-xs text-slate-400 mt-1">
                    {new Date(item.occurredAt).toLocaleString()}
                  </div>
                </div>
                {!item.readAt && (
                  <Button size="sm" variant="ghost" onClick={() => markOne.mutate(item.deliveryId)}>
                    {t("notifications.mark_read")}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          totalElements={data.totalElements}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
