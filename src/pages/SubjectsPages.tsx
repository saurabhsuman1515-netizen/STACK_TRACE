import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useCurriculum, useMastery } from "@/hooks/useData";
import { EmptyState, ErrorState, GlassCard, PageSkeleton, ProgressBar, StatusBadge } from "@/components/ui/primitives";

export function SubjectsPage() {
  const { idx, isLoading, error, refetch } = useCurriculum();
  const mastery = useMastery();
  if (isLoading || mastery.isLoading) return <PageSkeleton />;
  if (error || !idx) return <ErrorState message="Couldn't load subjects." onRetry={() => refetch()} />;
  if (mastery.isError) return <ErrorState message="Couldn't load your subject progress." onRetry={() => mastery.refetch()} />;
  const mastered = new Set((mastery.data ?? []).filter((m) => m.status === "mastered").map((m) => m.conceptId));
  return (
    <div className="space-y-6">
      <header><p className="label-mono">Curriculum</p><h1 className="mt-1 text-3xl font-bold">Subjects</h1></header>
      {idx.curriculum.subjects.length === 0 ? <EmptyState title="No subjects yet" description="Run supabase/seed.sql to add the Data Structures curriculum." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {idx.curriculum.subjects.map((s) => {
            const cs = idx.curriculum.concepts.filter((c) => c.subjectId === s.id);
            const done = cs.filter((c) => mastered.has(c.id)).length;
            return (
              <Link key={s.id} to={`/subjects/${s.id}`}>
                <GlassCard className="transition hover:-translate-y-0.5 hover:shadow-lift">
                  <p className="label-mono">{s.branch}</p>
                  <h2 className="mt-1 text-xl font-bold">{s.name}</h2>
                  <p className="mt-1 text-sm text-muted-fg">{s.description}</p>
                  <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-muted-fg"><span>{done} of {cs.length} mastered</span></div><ProgressBar value={cs.length ? done / cs.length : 0} tone="green" label="Subject progress" /></div>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand">View concepts <ArrowRight className="h-4 w-4" /></span>
                </GlassCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SubjectDetailPage() {
  const { id = "" } = useParams();
  const { idx, isLoading, error, refetch } = useCurriculum();
  const mastery = useMastery();
  if (isLoading || mastery.isLoading) return <PageSkeleton />;
  if (error || !idx) return <ErrorState message="Couldn't load this subject." onRetry={() => refetch()} />;
  if (mastery.isError) return <ErrorState message="Couldn't load your subject progress." onRetry={() => mastery.refetch()} />;
  const subject = idx.curriculum.subjects.find((s) => s.id === id);
  if (!subject) return <ErrorState message="Subject not found." />;
  const status = new Map((mastery.data ?? []).map((m) => [m.conceptId, m.status]));
  const concepts = idx.curriculum.concepts.filter((c) => c.subjectId === id);
  const semesters = [...new Set(concepts.map((c) => c.semester))].sort((a, b) => a - b);
  return (
    <div className="space-y-6">
      <header>
        <Link to="/subjects" className="text-sm text-brand hover:underline">← All subjects</Link>
        <h1 className="mt-2 text-3xl font-bold">{subject.name}</h1>
        <p className="max-w-2xl text-sm text-muted-fg">{subject.description}</p>
        <Link to={`/knowledge-map?subject=${subject.id}`} className="btn-outline mt-3">View on knowledge map</Link>
      </header>
      {semesters.map((sem) => (
        <section key={sem} aria-labelledby={`sem-${sem}`}>
          <h2 id={`sem-${sem}`} className="label-mono mb-2">Semester {sem}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {concepts.filter((c) => c.semester === sem).map((c) => (
              <GlassCard key={c.id} className="!p-4">
                <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{c.name}</h3><StatusBadge status={status.get(c.id) ?? "unassessed"} /></div>
                <p className="mt-1 line-clamp-2 text-sm text-muted-fg">{c.description}</p>
                <p className="mt-2 font-mono text-[11px] text-muted-fg">Needs: {c.prerequisites.length ? c.prerequisites.map((p) => idx.byId.get(p)?.name).join(", ") : "nothing"}</p>
                <Link to={`/diagnose?concept=${c.id}`} className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Diagnose</Link>
              </GlassCard>
            ))}
          </div>
        </section>
      ))}
      {concepts.length === 0 && <EmptyState title="No concepts in this subject yet" description="This curriculum hasn't been seeded with concepts for this subject." />}
    </div>
  );
}
