import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Link2, X } from "lucide-react";
import { repo } from "@/lib/data";
import { useToast } from "@/context/ToastContext";
import { ErrorState, GlassCard, PageSkeleton } from "@/components/ui/primitives";

export function ShareReportControls({ sessionId }: { sessionId: string }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const status = useQuery({
    queryKey: ["report-share-status", sessionId],
    queryFn: () => repo.getReportShareStatus(sessionId),
  });
  const create = useMutation({
    mutationFn: () => repo.createSharedReport(sessionId),
    onSuccess: async (createdToken) => {
      setToken(createdToken);
      await qc.invalidateQueries({ queryKey: ["report-share-status", sessionId] });
      toast.show("Read-only report link created.", "success");
    },
    onError: () => toast.show("Couldn't create a share link. Check your connection and try again.", "error"),
  });
  const revoke = useMutation({
    mutationFn: () => repo.revokeSharedReport(sessionId),
    onSuccess: async () => {
      setToken(null);
      await qc.invalidateQueries({ queryKey: ["report-share-status", sessionId] });
      toast.show("Report link revoked.", "success");
    },
    onError: () => toast.show("Couldn't revoke the share link. Check your connection and try again.", "error"),
  });

  if (status.isLoading) return <PageSkeleton />;
  if (status.isError) return <ErrorState message="Sharing status couldn't be loaded." onRetry={() => status.refetch()} />;

  const active = status.data ?? false;
  const shareUrl = token ? `${window.location.origin}/share/${token}` : null;
  async function copyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.show("Link copied.", "success");
    } catch {
      toast.show("Copy isn't available here. Select and copy the link manually.", "error");
    }
  }

  return (
    <GlassCard>
      <p className="label-mono">Share this report</p>
      <h2 className="mt-1 text-lg font-semibold">Read-only report link</h2>
      <p className="mt-1 text-sm text-muted-fg">Only this report is shared. The link can be revoked at any time.</p>
      {shareUrl && (
        <div className="mt-4 flex flex-wrap gap-2">
          <input className="input min-w-0 flex-1" aria-label="Shareable report link" readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} />
          <button className="btn-outline" onClick={copyLink}><Copy className="h-4 w-4" />Copy</button>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>
          <Link2 className="h-4 w-4" />
          {create.isPending ? "Creating…" : active ? "Create new link" : "Create read-only link"}
        </button>
        {active && <button className="btn-outline" disabled={revoke.isPending} onClick={() => revoke.mutate()}><X className="h-4 w-4" />{revoke.isPending ? "Revoking…" : "Revoke link"}</button>}
      </div>
      {active && !token && <p className="mt-3 text-xs text-muted-fg">A link is active, but its secret isn't stored on this device. Create a new link to get a fresh URL.</p>}
    </GlassCard>
  );
}
