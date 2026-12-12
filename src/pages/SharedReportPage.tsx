import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { repo } from "@/lib/data";
import { ErrorState, GlassCard, PageSkeleton, StatusBadge } from "@/components/ui/primitives";

export default function SharedReportPage() {
  const { token = "" } = useParams();
  const reportQ = useQuery({ queryKey: ["shared-report", token], queryFn: () => repo.getSharedReport(token), enabled: !!token });

  if (!token) return <ErrorState message="This report link is invalid or has been revoked." />;
  if (reportQ.isLoading) return <PageSkeleton />;
  if (reportQ.isError) return <ErrorState message="This report couldn't be loaded. Check the link and try again." onRetry={() => reportQ.refetch()} />;
  const shared = reportQ.data;
  if (!shared) return <ErrorState message="This report link is invalid, expired, or has been revoked." />;

  const { result, conceptNames } = shared;
  const name = (id: string) => conceptNames[id] ?? "Concept";
  const root = result.rootCauses[0];
  const chain = root ? result.chains[root] ?? [root] : [];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <p className="label-mono">Shared read-only report</p>
      <GlassCard>
        <p className="label-mono">Target concept</p>
        <h1 className="mt-1 text-3xl font-bold">{name(result.targetId)}</h1>
        {root && <p className="mt-4 text-muted-fg">Most likely root cause: <strong className="text-[var(--fg)]">{name(root)}</strong></p>}
        {!root && <p className="mt-4 text-muted-fg">No root cause was identified from this short assessment.</p>}
        {chain.length > 0 && (
          <div className="mt-5">
            <p className="label-mono mb-2">Dependency chain</p>
            <ol className="flex flex-wrap gap-2" aria-label="Shared dependency chain">
              {chain.map((id) => <li key={id} className="rounded-xl border px-3 py-1.5 text-sm">{name(id)}</li>)}
            </ol>
          </div>
        )}
      </GlassCard>
      <GlassCard>
        <h2 className="text-lg font-semibold">Evidence summary</h2>
        {result.assessed.length === 0 ? <p className="mt-2 text-sm text-muted-fg">No concepts were assessable in this report.</p> : (
          <ul className="mt-3 divide-y hairline">
            {result.assessed.map((item) => (
              <li key={item.conceptId} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="font-medium">{name(item.conceptId)}</span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-fg">{Math.round((item.mastery ?? 0) * 100)}%</span>
                  <span className="text-xs capitalize text-muted-fg">{item.confidence} confidence</span>
                  <StatusBadge status={item.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
      <p className="rounded-2xl bg-brand/10 p-4 text-sm text-muted-fg">This is an evidence-based estimate from a short quiz, not a guaranteed cause. The report is read-only and contains no account details.</p>
    </div>
  );
}
