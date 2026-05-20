import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "warning" | "info";

interface Toast {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  duration?: number;
}

interface ToastContextValue {
  show: (toast: Omit<Toast, "id">) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((t: Omit<Toast, "id">) => {
    const id = `t${nextId.current++}`;
    setToasts((prev) => [...prev, { ...t, id }]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ show, dismiss }}>
      {children}
      <div className="pointer-events-none fixed top-4 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  useEffect(() => {
    const duration = toast.duration ?? 4000;
    if (duration <= 0) return;
    const handle = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(handle);
  }, [toast.duration, onDismiss]);

  const styles: Record<ToastVariant, { bar: string; icon: ReactNode }> = {
    success: { bar: "bg-emerald-500", icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" /> },
    error: { bar: "bg-red-500", icon: <XCircle className="h-5 w-5 text-red-600" /> },
    warning: { bar: "bg-amber-500", icon: <AlertTriangle className="h-5 w-5 text-amber-600" /> },
    info: { bar: "bg-blue-500", icon: <Info className="h-5 w-5 text-blue-600" /> },
  };
  const s = styles[toast.variant];

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-auto flex gap-3 items-start bg-white rounded-md shadow-lg border border-slate-200 overflow-hidden",
        "animate-in slide-in-from-right-4 fade-in-0 duration-200"
      )}
    >
      <div className={cn("w-1 self-stretch", s.bar)} />
      <div className="pt-3 shrink-0">{s.icon}</div>
      <div className="flex-1 py-3 pr-2 min-w-0">
        <p className="text-sm font-medium text-slate-900 truncate">{toast.title}</p>
        {toast.description && (
          <p className="text-xs text-slate-600 mt-0.5 break-words">{toast.description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="p-2 text-slate-400 hover:text-slate-700"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return {
    success: (title: string, description?: string) => ctx.show({ variant: "success", title, description }),
    error: (title: string, description?: string) => ctx.show({ variant: "error", title, description, duration: 6000 }),
    warning: (title: string, description?: string) => ctx.show({ variant: "warning", title, description }),
    info: (title: string, description?: string) => ctx.show({ variant: "info", title, description }),
    dismiss: ctx.dismiss,
  };
}
