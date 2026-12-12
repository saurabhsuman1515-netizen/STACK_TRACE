import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, X } from "lucide-react";
import { ancestorsOf } from "@/lib/graph/dag";
import { sampleMastery } from "@/lib/curriculum";
import { useCurriculum, useLearningPaths, useMastery } from "@/hooks/useData";
import { GraphLegend, KnowledgeGraph, type NodeState } from "@/components/graph/KnowledgeGraph";
import { ErrorState, GlassCard, PageSkeleton, ProgressBar, StatusBadge } from "@/components/ui/primitives";
import { pct } from "@/lib/utils";

export default function KnowledgeMapPage() {
  const { idx, isLoading, error, refetch } = useCurriculum();
  const mastery = useMastery();
  const paths = useLearningPaths();
  const [params] = useSearchParams();
  const [query, setQuery] = useState("");
  const [semester, setSemester] = useState<number | "all">("all");
  const [subject, setSubject] = useState<string | "all">(params.get("subject") ?? "all");
  const [selected, setSelected] = useState<string | null>(null);
  const [showPath, setShowPath] = useState(true);
  const [sample, setSample] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const records = useMemo(() => (sample && idx ? sampleMastery(idx) : mastery.data ?? []), [sample, idx, mastery.data]);
  const activePath = (paths.data ?? []).find((p) => p.items.some((i) => !i.completed));

  const { states, masteryMap, pathIds, visible } = useMemo(() => {
    const states = new Map<string, NodeState>();
    const masteryMap = new Map<string, number>();
    for (const r of records) { states.set(r.conceptId, r.status); masteryMap.set(r.conceptId, r.mastery); }
    const pathIds = new Set<string>();
    if (showPath && activePath && !sample) {
      for (const i of activePath.items) {
        pathIds.add(i.conceptId);
        if (!i.completed && i.id === activePath.items.find((x) => !x.completed)?.id) states.set(i.conceptId, "learning");
      }
    }
    const q = query.trim().toLowerCase();
    const visible = new Set((idx?.curriculum.concepts ?? []).filter((c) =>
      (semester === "all" || c.semester === semester) && (subject === "all" || c.subjectId === subject) && (!q || c.name.toLowerCase().includes(q))).map((c) => c.id));
    return { states, masteryMap, pathIds, visible };
  }, [records, activePath, showPath, sample, query, semester, subject, idx]);

  if (isLoading || mastery.isLoading || paths.isLoading) return <PageSkeleton />;
  if (error || !idx) return <ErrorState message="Couldn't load the curriculum." onRetry={() => refetch()} />;
  if (mastery.isError || paths.isError) return <ErrorState message="Couldn't load your map progress." onRetry={() => { mastery.refetch(); paths.refetch(); }} />;

  const semesters = [...new Set(idx.curriculum.concepts.map((c) => c.semester))].sort((a, b) => a - b);
  const sel = selected ? idx.byId.get(selected) : undefined;
  const selState = selected ? states.get(selected) ?? "unassessed" : "unassessed";
  const highlight = selected && idx ? new Set([selected, ...ancestorsOf(idx.graph, selected)]) : undefined;
  useEffect(() => {
    if (selected) closeRef.current?.focus();
    else triggerRef.current?.focus();
  }, [selected]);

  return (
    <div className="space-y-4">
      <header>
        <p className="label-mono">Knowledge heatmap</p>
        <h1 className="mt-1 text-3xl font-bold">Your curriculum map</h1>
        <p className="text-sm text-muted-fg">Arrows point from a prerequisite to the concept that needs it. Tap a concept for details.</p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-fg" />
          <input className="input !pl-9" placeholder="Search concepts…" aria-label="Search concepts" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select className="input !w-auto" aria-label="Filter by semester" value={semester} onChange={(e) => setSemester(e.target.value === "all" ? "all" : Number(e.target.value))}>
          <option value="all">All semesters</option>{semesters.map((s) => <option key={s} value={s}>Semester {s}</option>)}
        </select>
        {idx.curriculum.subjects.length > 1 && (
          <select className="input !w-auto" aria-label="Filter by subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="all">All subjects</option>{idx.curriculum.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        {activePath && <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" checked={showPath} onChange={(e) => setShowPath(e.target.checked)} />Highlight my learning path</label>}
      </div>

      <GraphLegend />
      {sample && <p role="note" className="rounded-xl bg-shaky/15 p-3 text-sm">Showing <strong>sample data</strong> for preview, not your results.</p>}
      {mastery.data?.length === 0 && !sample && (
        <p className="rounded-xl bg-brand/10 p-3 text-sm">Nothing assessed yet, so every concept is grey. <Link to="/diagnose" className="font-semibold text-brand hover:underline">Run a diagnosis</Link> or <button className="font-semibold text-brand hover:underline" onClick={() => setSample(true)}>preview with sample data</button>.</p>
      )}

      <details className="rounded-xl border hairline">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Browse concepts with keyboard</summary>
        <ul className="grid max-h-64 gap-1 overflow-y-auto p-2 sm:grid-cols-2" aria-label="Knowledge map concepts">
          {[...visible].map((id) => {
            const item = idx.byId.get(id);
            if (!item) return null;
            return <li key={id}><button className="min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-slate-500/10" aria-pressed={selected === id} onClick={(event) => {
              triggerRef.current = event.currentTarget;
              setSelected(id);
            }}>{item.name} · {states.get(id) ?? "Not yet assessed"}</button></li>;
          })}
        </ul>
      </details>

      {visible.size === 0 ? (
        <GlassCard className="text-center text-sm text-muted-fg">No concepts match these filters.</GlassCard>
      ) : (
        <KnowledgeGraph key={`${semester}-${subject}-${query}`} idx={idx} visibleIds={visible} states={states} mastery={masteryMap} pathIds={pathIds} highlightIds={highlight} selectedId={selected} onSelect={(id) => {
          triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setSelected(id);
        }} height="min(68vh, 640px)" />
      )}
      {sample && <button className="btn-outline" onClick={() => setSample(false)}>Hide sample data</button>}

      {sel && (
        <div className="glass fixed inset-x-0 bottom-0 z-50 max-h-[70vh] overflow-y-auto rounded-t-3xl p-5 md:inset-x-auto md:bottom-6 md:right-6 md:w-96 md:rounded-3xl" role="dialog" aria-label={`${sel.name} details`} onKeyDown={(event) => { if (event.key === "Escape") setSelected(null); }}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-xl font-bold">{sel.name}</h2><p className="font-mono text-xs text-muted-fg">Semester {sel.semester} · difficulty {sel.difficulty}/5</p></div>
            <button ref={closeRef} className="btn-ghost !px-2.5" aria-label="Close details" onClick={() => setSelected(null)}><X className="h-5 w-5" /></button>
          </div>
          <div className="mt-3 flex items-center gap-3"><StatusBadge status={selState} />{masteryMap.has(sel.id) && <span className="font-mono text-sm">{pct(masteryMap.get(sel.id))}</span>}</div>
          {masteryMap.has(sel.id) && <div className="mt-2"><ProgressBar value={masteryMap.get(sel.id)!} label="Estimated mastery" tone={selState === "mastered" ? "green" : selState === "shaky" ? "amber" : "red"} /></div>}
          <p className="mt-3 text-sm text-muted-fg">{sel.description}</p>
          <p className="label-mono mt-4">Prerequisites</p>
          <p className="text-sm">{sel.prerequisites.length ? sel.prerequisites.map((p) => idx.byId.get(p)?.name).join(", ") : "None"}</p>
          <Link to={`/diagnose?concept=${sel.id}`} className="btn-primary mt-4 w-full">Diagnose this concept</Link>
        </div>
      )}
    </div>
  );
}
