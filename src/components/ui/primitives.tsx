import { Component, useEffect, useRef, type ErrorInfo, type HTMLAttributes, type ReactNode } from "react";
import { AlertTriangle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { captureMonitoringError } from "@/lib/monitoring";
import type { MasteryStatus } from "@/lib/diagnostic/engine";

export function GlassCard({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("glass rounded-xl2 p-5", className)} {...props} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4 w-full", className)} aria-hidden />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      <Skeleton className="h-8 w-1/3" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      <Skeleton className="h-64" />
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl2 border border-dashed hairline px-6 py-10 text-center">
      {icon && <div className="mb-3 text-brand">{icon}</div>}
      <h3 className="text-base font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-fg">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-xl2 border border-alert/30 bg-alert/5 px-6 py-8 text-center">
      <AlertTriangle className="mb-2 h-6 w-6 text-alert" />
      <p className="text-sm">{message}</p>
      {onRetry && <button className="btn-outline mt-4" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function ProgressBar({ value, label, tone = "brand" }: { value: number; label?: string; tone?: "brand" | "green" | "amber" | "red" }) {
  const v = Math.max(0, Math.min(1, value));
  const colour = { brand: "bg-brand", green: "bg-mastered", amber: "bg-shaky", red: "bg-alert" }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} className="h-2 w-full overflow-hidden rounded-full bg-slate-500/15">
      <div className={cn("h-full rounded-full transition-all duration-500", colour)} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export const STATUS_META: Record<MasteryStatus | "learning", { label: string; colour: string; textColour: string; chip: string }> = {
  mastered: { label: "Mastered", colour: "var(--mastered)", textColour: "var(--mastered-text)", chip: "bg-mastered/15 text-mastered" },
  shaky: { label: "Shaky", colour: "var(--shaky)", textColour: "var(--shaky-text)", chip: "bg-shaky/15 text-shaky" },
  gap: { label: "Knowledge gap", colour: "var(--alert)", textColour: "var(--alert-text)", chip: "bg-alert/15 text-alert" },
  unassessed: { label: "Not yet assessed", colour: "var(--grey)", textColour: "var(--muted)", chip: "bg-slate-500/15 text-muted-fg" },
  learning: { label: "Currently learning", colour: "var(--learning)", textColour: "var(--brand-text)", chip: "bg-brand/15 text-brand" },
};

export function StatusBadge({ status }: { status: MasteryStatus | "learning" }) {
  const m = STATUS_META[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", m.chip)}>
      <span className="h-2 w-2 rounded-full" style={{ background: m.colour }} aria-hidden />
      {m.label}
    </span>
  );
}

/** Accessible modal: focus is trapped on open, Escape closes, focus returns to the trigger. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center p-4">
      <div className="absolute inset-0 bg-navy/50 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="card-solid relative w-full max-w-md rounded-xl2 p-6 shadow-glass outline-none">
        <button onClick={onClose} aria-label="Close dialog" className="absolute right-3 top-3 rounded-lg p-2 hover:bg-slate-500/10"><X className="h-4 w-4" /></button>
        <h2 className="pr-8 text-lg font-semibold">{title}</h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

interface BoundaryState { error: Error | null }
export class ErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI error:", error, info.componentStack);
    captureMonitoringError(error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-[60vh] place-items-center p-6">
        <ErrorState message="Something broke while rendering this page." onRetry={() => { this.setState({ error: null }); }} />
      </div>
    );
  }
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight", className)}>
      <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden>
        <rect width="64" height="64" rx="14" fill="#101827" />
        <path d="M18 20h28M18 32h20M18 44h12" stroke="#2c99d6" strokeWidth="5" strokeLinecap="round" />
        <circle cx="46" cy="44" r="6" fill="#eb2f33" />
      </svg>
      StackTrace
    </span>
  );
}
