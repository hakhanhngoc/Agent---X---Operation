import { useState } from "react";
import { Bell, Check, CheckCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useInbox, useMarkAllRead, useMarkRead, useUnreadCount } from "@/hooks/useNotifications";

function severityColor(sev: string) {
  if (sev === "ERROR") return "border-l-red-500";
  if (sev === "WARNING") return "border-l-amber-500";
  return "border-l-blue-400";
}

export function NotificationBell() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data: count = 0 } = useUnreadCount();
  const { data: page } = useInbox(0, 8);
  const markAll = useMarkAllRead();
  const markOne = useMarkRead();

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-md hover:bg-slate-100 text-slate-700"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold leading-[18px] text-center">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-96 max-h-[80vh] bg-white border border-slate-200 rounded-lg shadow-lg z-40 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b">
              <span className="font-semibold text-slate-900">{t("notifications.title")}</span>
              <button
                type="button"
                onClick={() => markAll.mutate()}
                className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                disabled={count === 0}
              >
                <CheckCheck className="h-3 w-3" />
                {t("notifications.mark_all_read")}
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              {!page || page.content.length === 0 ? (
                <div className="text-sm text-slate-500 px-3 py-8 text-center">
                  {t("notifications.empty")}
                </div>
              ) : (
                page.content.map((item) => (
                  <div
                    key={item.deliveryId}
                    className={`px-3 py-2 border-b border-l-4 ${severityColor(item.severity)} ${item.readAt ? "bg-white" : "bg-blue-50/40"} hover:bg-slate-50`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">{item.subject}</div>
                        <div className="text-xs text-slate-600 line-clamp-2 mt-0.5 whitespace-pre-line">{item.body}</div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          {new Date(item.occurredAt).toLocaleString()}
                        </div>
                      </div>
                      {!item.readAt && (
                        <button
                          type="button"
                          onClick={() => markOne.mutate(item.deliveryId)}
                          className="shrink-0 p-1 rounded hover:bg-slate-200 text-slate-500"
                          title={t("notifications.mark_read") as string}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="block text-center text-sm text-blue-600 border-t py-2 hover:bg-slate-50"
            >
              {t("notifications.view_all")}
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
