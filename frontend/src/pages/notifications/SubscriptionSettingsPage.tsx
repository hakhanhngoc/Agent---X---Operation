import { useTranslation } from "react-i18next";
import { useEventTypes, useSubscriptions, useUpsertSubscription } from "@/hooks/useNotifications";
import { Alert } from "@/components/ui/Alert";
import type { NotificationChannel } from "@/types/notifications";

const CHANNELS: NotificationChannel[] = ["INBOX", "EMAIL"];

const EVENT_LABEL_VI: Record<string, string> = {
  "*": "Tất cả event",
  CI_STATUS_CHANGED: "CI đổi trạng thái",
  CI_CREATED: "Tạo CI mới",
  CI_DELETED: "Xóa CI",
  SSL_EXPIRING: "SSL sắp hết hạn",
  SSL_EXPIRED: "SSL đã hết hạn",
  LICENSE_EXPIRING: "License sắp hết hạn",
  LICENSE_EXPIRED: "License đã hết hạn",
  CONTRACT_EXPIRING: "Hợp đồng sắp hết hạn",
  CONTRACT_EXPIRED: "Hợp đồng đã hết hạn",
  WARRANTY_EXPIRING: "Bảo hành sắp hết",
  IMPORT_JOB_FAILED: "Import thất bại",
  IMPORT_JOB_COMPLETED: "Import hoàn tất",
  USER_LOCKED: "User bị khóa",
};

export function SubscriptionSettingsPage() {
  const { t } = useTranslation();
  const { data: events = [] } = useEventTypes();
  const { data: subs = [], error } = useSubscriptions();
  const upsert = useUpsertSubscription();

  const eventList = ["*", ...events];

  function isEnabled(eventType: string, channel: NotificationChannel) {
    return subs.some(s => s.eventType === eventType && s.channel === channel && s.enabled);
  }

  function toggle(eventType: string, channel: NotificationChannel) {
    const enabled = !isEnabled(eventType, channel);
    upsert.mutate({ eventType, channel, enabled });
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <h1 className="text-2xl font-bold text-slate-900">{t("notifications.subscriptions_title")}</h1>
      <p className="text-sm text-slate-600">{t("notifications.subscriptions_help")}</p>

      {error && <Alert variant="destructive">{String(error)}</Alert>}

      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-700">{t("notifications.event_type")}</th>
              {CHANNELS.map(c => (
                <th key={c} className="text-center px-3 py-2 font-medium text-slate-700 w-24">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {eventList.map((evt) => (
              <tr key={evt} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2">
                  <div className="font-medium text-slate-900">
                    {EVENT_LABEL_VI[evt] ?? evt}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">{evt}</div>
                </td>
                {CHANNELS.map(c => (
                  <td key={c} className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={isEnabled(evt, c)}
                      onChange={() => toggle(evt, c)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="text-xs text-slate-500">
        {t("notifications.subscriptions_footer")}
      </div>
    </div>
  );
}
