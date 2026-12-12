import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Search } from "lucide-react";
import { repo } from "@/lib/data";
import { ancestorsOf } from "@/lib/graph/dag";
import { DEFAULT_CONFIG } from "@/lib/diagnostic/engine";
import { useCurriculum, useSessions } from "@/hooks/useData";
import { useToast } from "@/context/ToastContext";
import { EmptyState, ErrorState, GlassCard, PageSkeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export default function DiagnosePage() {
  const { idx, isLoading, error, refetch } = useCurriculum();
  const sessions = useSessions();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [params] = useSearchParams();
  const reviewId = params.get("review");
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [targetId, setTargetId] = useState<string | null>(params.get("concept"));
  const [starting, setStarting] = useState(false);

  const activeSubject = subjectId ?? idx?.curriculum.subjects[0]?.id ?? null;
  const concepts = useMemo(
    () => (idx?.curriculum.concepts ?? []).filter((c) => c.subjectId === activeSubject && c.name.toLowerCase().includes(query.trim().toLowerCase())),
    [idx, activeSubject, query],
  );

  if (isLoading) return <PageSkeleton />;
  if (error || !idx) return <ErrorState message="Couldn't load the curriculum. Check your connection and try again." onRetry={() => refetch()} />;
  if (sessions.isLoading) return <PageSkeleton />;
  if (sessions.isError) return <ErrorState message="Couldn't load your active diagnoses." onRetry={() => sessions.refetch()} />;
  if (idx.curriculum.concepts.length === 0) return <EmptyState title="No curriculum yet" description="Run the seed script in Supabase to add the Data Structures curriculum." />;

  const target = targetId ? idx.byId.get(targetId) : undefined;
  const prereqCount = target ? ancestorsOf(idx.graph, target.id).size : 0;
  const inProgress = sessions.data?.find((s) => s.status === "in_progress");

  async function start() {
    if (!target || starting) return;
    setStarting(true);
    try {
      const id = await repo.startSession(target.id, DEFAULT_CONFIG.masteryThreshold, DEFAULT_CONFIG.questionsPerConcept);
      await qc.invalidateQueries({ queryKey: ["sessions"] });
      navigate(`/diagnose/${id}${reviewId ? `?review=${encodeURIComponent(reviewId)}` : ""}`);
    } catch {
      toast.show("Couldn't start the diagnosis. Check your connection and try again.", "error");
      setStarting(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="label-mono">New StackTrace</p>
        <h1 className="mt-1 text-3xl font-bold">What are you struggling with?</h1>
        <p className="mt-1 max-w-xl text-muted-fg">Pick the concept that feels hard. StackTrace will quiz you on it, then trace back through its prerequisites only as far as needed.</p>
      </header>

      {inProgress && (
        <GlassCard className="flex flex-wrap items-center justify-between gap-3 border-brand/40">
          <div><p className="font-semibold">You have a diagnosis in progress</p><p className="text-sm text-muted-fg">Target: {idx.byId.get(inProgress.targetConceptId)?.name}</p></div>
          <button className="btn-outline" onClick={() => navigate(`/diagnose/${inProgress.id}`)}>Resume</button>
        </GlassCard>
      )}

      {idx.curriculum.subjects.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Subjects">
          {idx.curriculum.subjects.map((s) => (
            <button key={s.id} role="tab" aria-selected={activeSubject === s.id} onClick={() => { setSubjectId(s.id); setTargetId(null); }} className={cn("btn-outline", activeSubject === s.id && "!border-brand !bg-brand/10 text-brand")}>{s.name}</button>
          ))}
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-fg" />
        <input className="input !pl-10" placeholder="Search concepts…" aria-label="Search concepts" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {concepts.length === 0 ? (
        <EmptyState title="No concept matches your search" description="Try a different word." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="Target concept">
          {concepts.map((c) => (
            <button key={c.id} role="radio" aria-checked={targetId === c.id} onClick={() => setTargetId(c.id)} className={cn("glass rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift", targetId === c.id && "!border-brand ring-2 ring-brand/40")}>
              <div className="flex items-center justify-between"><span className="font-semibold">{c.name}</span><span className="font-mono text-[11px] text-muted-fg">Sem {c.semester}</span></div>
              <p className="mt-1 line-clamp-2 text-sm text-muted-fg">{c.description}</p>
              <p className="mt-2 font-mono text-[11px] text-muted-fg">{ancestorsOf(idx.graph, c.id).size} prerequisite{ancestorsOf(idx.graph, c.id).size === 1 ? "" : "s"}</p>
            </button>
          ))}
        </div>
      )}

      {target && (
        <div className="glass sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <div>
            <p className="font-semibold">{target.name}</p>
            <p className="text-sm text-muted-fg">About {DEFAULT_CONFIG.questionsPerConcept} questions per concept. {prereqCount === 0 ? "No prerequisites to trace." : `Up to ${prereqCount} prerequisite${prereqCount === 1 ? "" : "s"} may be checked, only if needed.`}</p>
          </div>
          <button className="btn-primary" disabled={starting} onClick={start}>{starting ? "Starting…" : "Start diagnosing"} <ArrowRight className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
