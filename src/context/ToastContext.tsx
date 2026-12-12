import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";

type Kind = "success" | "error" | "info";
interface Toast { id: number; kind: Kind; message: string; actionLabel?: string; onAction?: () => void; sticky?: boolean }
interface ToastApi {
  show(message: string, kind?: Kind, opts?: { actionLabel?: string; onAction?: () => void; sticky?: boolean }): number;
  dismiss(id: number): void;
}
const ToastContext = createContext<ToastApi | null>(null);
let counter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback<ToastApi["show"]>((message, kind = "info", opts) => {
    const id = ++counter;
    setToasts((t) => [...t, { id, kind, message, ...opts }]);
    if (!opts?.sticky) setTimeout(() => dismiss(id), 5000);
    return id;
  }, [dismiss]);
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  const icon = { success: <CheckCircle2 className="h-5 w-5 text-mastered" />, error: <XCircle className="h-5 w-5 text-alert" />, info: <Info className="h-5 w-5 text-brand" /> };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:items-end" role="region" aria-label="Notifications">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              role={t.kind === "error" ? "alert" : "status"}
              className="glass pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl p-3.5"
            >
              {icon[t.kind]}
              <p className="flex-1 text-sm">{t.message}</p>
              {t.actionLabel && (
                <button className="text-sm font-semibold text-brand" onClick={() => { t.onAction?.(); dismiss(t.id); }}>{t.actionLabel}</button>
              )}
              <button aria-label="Dismiss notification" onClick={() => dismiss(t.id)} className="text-muted-fg hover:opacity-70"><X className="h-4 w-4" /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
