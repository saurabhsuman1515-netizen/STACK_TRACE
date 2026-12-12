import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ExternalLink } from "lucide-react";
import { repo } from "@/lib/data";
import { statusMap } from "@/lib/curriculum";
import { useCurriculum, useMastery } from "@/hooks/useData";
import { useToast } from "@/context/ToastContext";
import { ErrorState, GlassCard, PageSkeleton, ProgressBar, StatusBadge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { RetestButton } from "@/components/diagnostic/RetestButton";

export default function LearningPathPage() {
  const { id = "" } = useParams();
  const { idx, isLoading: curLoading, error: curError, refetch: refetchCurriculum } = useCurriculum();
  const mastery = useMastery();
  const pathQ = useQuery({ queryKey: ["path", id], queryFn: () => repo.getLearningPath(id), enabled: !!id });
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);

  const toggle = useMutation({
    mutationFn: ({ itemId, completed }: { itemId: string; completed: boolean }) => repo.setPathItemCompleted(itemId, completed),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["path", id] }); qc.invalidateQueries({ queryKey: ["paths"] }); },
    onError: () => toast.show("Couldn't update progress. Check your connection and try again.", "error"),
  });

  if (curLoading || pathQ.isLoading || mastery.isLoading) return <PageSkeleton />;
  if (curError || !idx) return <ErrorState message="Couldn't load the curriculum." onRetry={() => refetchCurriculum()} />;
  if (pathQ.error) return <ErrorState message="Couldn't load this learning path." onRetry={() => pathQ.refetch()} />;
  if (mastery.isError) return <ErrorState message="Couldn't load your mastery records." onRetry={() => mastery.refetch()} />;
  const path = pathQ.data;
  if (!path) return <ErrorState message="Learning path not found." />;

  const statuses = statusMap(mastery.data ?? []);
  const done = path.items.filter((i) => i.completed).length;
  const firstOpen = path.items.find((i) => !i.completed)?.id;
  const target = idx.byId.get(path.targetConceptId);

  return (
    <div className="space-y-6">
      <header>
        <p className="label-mono">Learning path</p>
        <h1 className="mt-1 text-3xl font-bold">Fix your foundation for {target?.name}</h1>
        <p className="mt-1 text-muted-fg">Ordered so each concept's prerequisites come first. Concepts you already passed are left out.</p>
        <div className="mt-4 max-w-md">
          <div className="mb-1 flex justify-between text-xs text-muted-fg"><span>{done} of {path.items.length} completed</span><span>{path.items.length ? Math.round((done / path.items.length) * 100) : 0}%</span></div>
          <ProgressBar value={path.items.length ? done / path.items.length : 0} label="Learning path progress" tone="green" />
        </div>
      </header>

      {path.items.length === 0 ? <GlassCard>This path has no steps.</GlassCard> : (
        <ol className="space-y-3">
          {path.items.map((item, i) => {
            const c = idx.byId.get(item.conceptId);
            if (!c) return null;
            const isOpen = open === item.id;
            const state = item.completed ? "mastered" : item.id === firstOpen ? "learning" : statuses.get(c.id) ?? "unassessed";
            return (
              <li key={item.id}>
                <GlassCard className={cn("!p-0", item.id === firstOpen && "ring-2 ring-brand/50")}>
                  <div className="flex items-center gap-3 p-4">
                    <button
                      role="checkbox"
                      aria-checked={item.completed}
                      aria-label={`Mark ${c.name} as ${item.completed ? "not completed" : "completed"}`}
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate({ itemId: item.id, completed: !item.completed })}
                      className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 transition", item.completed ? "border-mastered bg-mastered text-white" : "hairline hover:border-brand")}
                    >
                      {item.completed ? <Check className="h-5 w-5" /> : <span className="font-mono text-xs">{i + 1}</span>}
                    </button>
                    <button className="flex flex-1 items-center justify-between gap-3 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : item.id)}>
                      <span>
                        <span className={cn("block font-semibold", item.completed && "text-muted-fg line-through")}>{c.name}</span>
                        <span className="font-mono text-[11px] text-muted-fg">Semester {c.semester} · difficulty {c.difficulty}/5</span>
                      </span>
                      <span className="flex items-center gap-2"><StatusBadge status={state} /><ChevronDown className={cn("h-4 w-4 transition", isOpen && "rotate-180")} /></span>
                    </button>
                  </div>
                  {isOpen && (
                    <div className="hairline space-y-4 border-t p-4 text-sm">
                      <p className="text-muted-fg">{c.description}</p>
                      <div>
                        <p className="label-mono mb-1">Learning objectives</p>
                        <ul className="list-disc space-y-1 pl-5">{c.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
                      </div>
                      {c.resources.length > 0 && (
                        <div>
                          <p className="label-mono mb-1">Recommended resources</p>
                          <ul className="space-y-1">{c.resources.map((r) => <li key={r.url}><a className="inline-flex items-center gap-1 text-brand hover:underline" href={r.url} target="_blank" rel="noreferrer noopener">{r.title}<ExternalLink className="h-3 w-3" /></a></li>)}</ul>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <Link to={`/diagnose?concept=${c.id}`} className="btn-outline">Practice: take a quick check</Link>
                      </div>
                    </div>
                  )}
                  {item.completed && (
                    <div className="hairline border-t p-4">
                      <RetestButton conceptId={c.id} conceptName={c.name} pathId={path.id} />
                    </div>
                  )}
                </GlassCard>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
