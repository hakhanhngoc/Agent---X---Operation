import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useServiceList } from "@/hooks/useServices";
import type { ServiceInstance } from "@/types/service";

interface Props {
  open: boolean;
  onClose: () => void;
  onPick: (svc: ServiceInstance) => void;
  /** Loại trừ các id (vd: chính node hiện tại + tất cả descendants để tránh cycle). */
  excludeIds: Set<number>;
  /** Tiêu đề + hint i18n key prefix. */
  title?: string;
  hint?: string;
}

const TYPE_BADGE: Record<string, string> = {
  CFS: "bg-indigo-100 text-indigo-700",
  RFS: "bg-purple-100 text-purple-700",
};

const STATE_BADGE: Record<string, string> = {
  DESIGN: "bg-slate-100 text-slate-600",
  FEASIBILITY: "bg-slate-100 text-slate-600",
  RESERVED: "bg-amber-100 text-amber-700",
  ACTIVE: "bg-emerald-100 text-emerald-700",
  SUSPENDED: "bg-orange-100 text-orange-700",
  TERMINATED: "bg-slate-200 text-slate-500",
};

export function ServicePickerDialog({
  open,
  onClose,
  onPick,
  excludeIds,
  title,
  hint,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");

  // Debounce input by 300ms
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(query), 300);
    return () => clearTimeout(id);
  }, [query]);

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setQuery("");
      setDebouncedQ("");
    }
  }, [open]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const { data, isLoading } = useServiceList(
    { q: debouncedQ || undefined },
    0,
    25,
    "name,asc",
  );

  const candidates = useMemo<ServiceInstance[]>(() => {
    const items = data?.content ?? [];
    return items.filter((s) => !excludeIds.has(s.id));
  }, [data, excludeIds]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm"
      onClick={(e) => {
        // close on backdrop click
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            {title ?? t("services.tree.picker_title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-900"
            aria-label={t("common.close")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-slate-200 space-y-2">
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("services.tree.picker_placeholder")}
              className="pl-9 h-10"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="p-4 text-sm text-slate-500 text-center">
              {t("common.loading")}
            </div>
          ) : candidates.length === 0 ? (
            <div className="p-4 text-sm text-slate-500 text-center">
              {debouncedQ
                ? t("services.tree.picker_no_results")
                : t("services.tree.picker_empty_hint")}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {candidates.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onPick(s);
                      onClose();
                    }}
                    className="w-full text-left p-3 hover:bg-slate-50 flex items-center gap-3"
                  >
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                        TYPE_BADGE[s.serviceType] ?? "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {s.serviceType}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 truncate">{s.name}</div>
                      <div className="text-[11px] text-slate-500 truncate font-mono">{s.code}</div>
                    </div>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                        STATE_BADGE[s.state] ?? "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {s.state}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {t("common.cancel")}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Helper: thu thập tất cả id descendant từ ServiceTreeNode root + chính nó. */
export function collectTreeIds(node: { id: number; children: { id: number; children: unknown[] }[] } | null | undefined): Set<number> {
  const out = new Set<number>();
  if (!node) return out;
  function walk(n: { id: number; children: unknown[] }) {
    out.add(n.id);
    for (const c of n.children || []) walk(c as { id: number; children: unknown[] });
  }
  walk(node as { id: number; children: unknown[] });
  return out;
}
