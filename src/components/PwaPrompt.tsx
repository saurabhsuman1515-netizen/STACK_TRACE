import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Download, WifiOff } from "lucide-react";
import { useToast } from "@/context/ToastContext";
import { useOnline } from "@/hooks/useOnline";

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

/** Update toast, offline banner and an install button, all driven by real browser events. */
export function PwaPrompt() {
  const toast = useToast();
  const online = useOnline();
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW();
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    if (!needRefresh) return;
    const id = toast.show("A new version of StackTrace is ready.", "info", {
      sticky: true, actionLabel: "Update", onAction: () => void updateServiceWorker(true),
    });
    return () => toast.dismiss(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needRefresh]);

  useEffect(() => {
    const handler = (e: Event) => { e.preventDefault(); setInstallEvent(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  return (
    <>
      {!online && (
        <div role="status" className="fixed inset-x-0 top-0 z-[95] flex items-center justify-center gap-2 bg-navy px-4 py-2 text-sm text-white">
          <WifiOff className="h-4 w-4" /> You're offline. Diagnostics and progress need a connection.
        </div>
      )}
      {installEvent && (
        <button
          className="btn-primary fixed bottom-20 right-4 z-[80] shadow-lift md:bottom-6"
          onClick={async () => { await installEvent.prompt(); await installEvent.userChoice; setInstallEvent(null); }}
        >
          <Download className="h-4 w-4" /> Install app
        </button>
      )}
    </>
  );
}
