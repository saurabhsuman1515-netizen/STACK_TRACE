import { motion } from "framer-motion";
import { ArrowRight, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { repo, type LearningPath } from "@/lib/data";
import type { CurriculumIndex } from "@/lib/curriculum";
import type { DiagnosisResult, MasteryStatus } from "@/lib/diagnostic/engine";
import { statusFor, DEFAULT_CONFIG } from "@/lib/diagnostic/engine";
import { GlassCard, StatusBadge } from "@/components/ui/primitives";
import { cn, pct } from "@/lib/utils";
import { RetestButton } from "./RetestButton";
import { useToast } from "@/context/ToastContext";
import { ShareReportControls } from "./ShareReportControls";

interface Props {
  idx: CurriculumIndex;
  result: DiagnosisResult;
  pathId?: string | null;
  path?: LearningPath | null;
  sessionId?: string;
}

function chipTone(status: MasteryStatus, isRoot: boolean) {
  if (isRoot) return "border-alert bg-alert/10 text-alert";
  if (status === "shaky") return "border-shaky bg-shaky/10 text-amber-600";
  if (status === "mastered") return "border-mastered bg-mastered/10 text-mastered";
  if (status === "gap") return "border-alert/50 bg-alert/5 text-alert";
  return "border-slate-400/50 text-muted-fg";
}

/** Picks the root cause to feature: the one with the longest chain to the target (deepest in the dependency stack). */
function primaryRoot(result: DiagnosisResult): string | undefined {
  return [...result.rootCauses].sort((a, b) => (result.chains[b]?.length ?? 0) - (result.chains[a]?.length ?? 0) || a.localeCompare(b))[0];
}

export function RootCauseReveal({ idx, result, pathId, path, sessionId }: Props) {
  const name = (id: string) => idx.byId.get(id)?.name ?? "Unknown";
  const target = idx.byId.get(result.targetId);
  const masteryOf = new Map(result.assessed.map((a) => [a.conceptId, a.mastery]));
  const statusOf = (id: string): MasteryStatus => {
    const m = masteryOf.get(id);
    return m == null ? "unassessed" : statusFor(m, { ...DEFAULT_CONFIG, masteryThreshold: result.threshold, shakyThreshold: Math.min(0.5, result.threshold) });
  };

  if (result.assessed.length === 0) {
    return (
      <GlassCard>
        <h1 className="text-2xl font-bold">No diagnosis available</h1>
        <p className="mt-2 text-muted-fg">No questions were available for {target?.name ?? "this concept"} or its prerequisites, so nothing could be assessed.</p>
        {pathId
          ? <Link to={`/learning-path/${pathId}`} className="btn-primary mt-5">View the suggested path</Link>
          : <Link to="/diagnose" className="btn-outline mt-5">Choose another concept</Link>}
      </GlassCard>
    );
  }

  const root = primaryRoot(result);
  const chain = root ? result.chains[root] ?? [root] : [];
  const others = result.rootCauses.filter((r) => r !== root);
  const passedChips = result.passed.filter((id) => id !== result.targetId);

  return (
    <div className="space-y-6">
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="label-mono">Your StackTrace is ready.</motion.p>

      {result.targetPassed ? (
        <GlassCard>
          <p className="label-mono">Target</p>
          <h1 className="mt-1 text-3xl font-bold">{target?.name}</h1>
          <p className="mt-3 text-muted-fg">
            You scored {pct(masteryOf.get(result.targetId))} on this concept, above the {pct(result.threshold)} threshold, so StackTrace did not look further back. A short quiz can't prove complete understanding, but this is a good sign. Try a harder concept or practise implementation problems.
          </p>
        </GlassCard>
      ) : (
        <>
          <GlassCard className="overflow-hidden">
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <p className="label-mono">Target</p>
                <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{target?.name}</h1>
              </div>
              <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 }}>
                <p className="label-mono text-alert">Most likely root cause</p>
                <h2 className="mt-1 text-3xl font-bold text-alert sm:text-4xl">{root ? name(root) : "Not determined"}</h2>
                {root && <p className="mt-1 font-mono text-xs text-muted-fg">Semester {idx.byId.get(root)?.semester} · {pct(masteryOf.get(root))} estimated mastery</p>}
              </motion.div>
            </div>

            {root && (
              <p className="mt-5 text-sm leading-relaxed text-muted-fg sm:text-base">
                Your diagnostic results suggest <strong className="text-[var(--fg)]">{name(root)}</strong> is currently a weak prerequisite.
                {chain.length > 1 && <> {chain.slice(1).map(name).join(", ")} build on it, which may help explain the difficulty with {target?.name}.</>}
              </p>
            )}

            {chain.length > 0 && (
              <div className="mt-6">
                <p className="label-mono mb-2">Dependency chain</p>
                <ol className="flex flex-wrap items-center gap-2" aria-label="Dependency chain from root cause to target">
                  {chain.map((id, i) => (
                    <motion.li key={id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.12 }} className="flex items-center gap-2">
                      <span className={cn("rounded-xl border px-3 py-1.5 text-sm font-semibold", chipTone(statusOf(id), id === root))}>
                        {name(id)}{id === root && " ←"}
                      </span>
                      {i < chain.length - 1 && <ArrowRight className="h-4 w-4 text-muted-fg" aria-hidden />}
                    </motion.li>
                  ))}
                </ol>
              </div>
            )}
          </GlassCard>

          <div className="flex gap-3 rounded-2xl bg-brand/10 p-4 text-sm" role="note">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
            <p>This is an evidence-based estimate from a short quiz, not a guaranteed cause. Weak results can also come from question wording, a bad day, or topics the quiz didn't cover.</p>
          </div>
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <GlassCard><p className="label-mono">Concepts assessed</p><p className="mt-1 text-3xl font-bold">{result.assessed.length}</p></GlassCard>
        <GlassCard><p className="label-mono">Passed</p><p className="mt-1 text-3xl font-bold text-mastered">{result.passed.length}</p></GlassCard>
        <GlassCard><p className="label-mono">Need revision</p><p className="mt-1 text-3xl font-bold text-alert">{result.needsRevision.length}</p></GlassCard>
      </div>

      {others.length > 0 && (
        <GlassCard>
          <p className="label-mono">Other possible root causes</p>
          <div className="mt-2 flex flex-wrap gap-2">{others.map((id) => <span key={id} className={cn("rounded-xl border px-3 py-1.5 text-sm font-semibold", chipTone(statusOf(id), true))}>{name(id)}</span>)}</div>
          <p className="mt-2 text-sm text-muted-fg">These are separate weak foundations: each has prerequisites you passed.</p>
        </GlassCard>
      )}

      <GlassCard>
        <h3 className="text-lg font-semibold">Why StackTrace flagged these</h3>
        <p className="mt-1 text-sm text-muted-fg">Starting at {target?.name}, StackTrace moved backwards through prerequisites. It stopped on any concept you passed (≥ {pct(result.threshold)}) and kept going on the rest.</p>
        <ul className="mt-4 divide-y hairline">
          {result.assessed.map((a) => (
            <li key={a.conceptId} className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-sm font-medium">{name(a.conceptId)}</span>
              <span className="flex items-center gap-3"><span className="font-mono text-xs text-muted-fg">{pct(a.mastery)}</span><span className="text-xs capitalize text-muted-fg">{a.confidence} confidence</span><StatusBadge status={a.status} /></span>
            </li>
          ))}
          {result.unassessable.map((id) => (
            <li key={id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-sm font-medium">{name(id)}</span><span className="text-xs text-muted-fg">No questions available yet</span>
            </li>
          ))}
        </ul>
        {passedChips.length > 0 && <p className="mt-3 text-xs text-muted-fg">Branches ending at passed concepts were not expanded further.</p>}
      </GlassCard>

      {!result.targetPassed && pathId && (
        <div className="flex flex-wrap gap-3">
          <Link to={`/learning-path/${pathId}`} className="btn-primary">Start Fixing My Foundation <ArrowRight className="h-4 w-4" /></Link>
          <Link to="/knowledge-map" className="btn-outline">See knowledge map</Link>
        </div>
      )}
      {!result.targetPassed && pathId && path && <NextActionCard idx={idx} path={path} />}
      {sessionId && <ShareReportControls sessionId={sessionId} />}
      {result.targetPassed && <Link to="/diagnose" className="btn-primary">Diagnose another concept</Link>}
    </div>
  );
}

function NextActionCard({ idx, path }: { idx: CurriculumIndex; path: LearningPath }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [completedConceptId, setCompletedConceptId] = useState<string | null>(null);
  const next = path.items.find((item) => !item.completed);
  const concept = next ? idx.byId.get(next.conceptId) : undefined;
  const markDone = useMutation({
    mutationFn: () => next ? repo.setPathItemCompleted(next.id, true) : Promise.resolve(),
    onSuccess: async () => {
      if (concept) setCompletedConceptId(concept.id);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["path", path.id] }),
        qc.invalidateQueries({ queryKey: ["paths"] }),
      ]);
    },
    onError: () => toast.show("Couldn't mark this concept done. Check your connection and try again.", "error"),
  });

  if (completedConceptId) {
    const completedConcept = idx.byId.get(completedConceptId);
    return (
      <GlassCard className="border-mastered/40">
        <p className="label-mono text-mastered">Marked done</p>
        <h2 className="mt-1 text-lg font-semibold">Re-test this concept</h2>
        {completedConcept && <RetestButton conceptId={completedConcept.id} conceptName={completedConcept.name} pathId={path.id} />}
      </GlassCard>
    );
  }
  if (!concept || !next) return null;
  const resource = concept.resources[0];
  return (
    <GlassCard className="border-brand/40">
      <p className="label-mono text-brand">Next action</p>
      <h2 className="mt-1 text-xl font-semibold">{concept.name}</h2>
      <p className="mt-1 text-sm text-muted-fg">The next prerequisite in your path is the most useful place to focus now.</p>
      {resource && <a className="mt-3 inline-flex text-sm text-brand hover:underline" href={resource.url} target="_blank" rel="noreferrer noopener">{resource.title}</a>}
      <button className="btn-primary mt-4" disabled={markDone.isPending} onClick={() => markDone.mutate()}>
        {markDone.isPending ? "Saving…" : "Mark done"}
      </button>
    </GlassCard>
  );
}
