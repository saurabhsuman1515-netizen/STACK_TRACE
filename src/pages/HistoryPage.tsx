import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { progressionBySession, sessionScore, weeklyActivity } from "@/lib/analytics";
import { useAnswers, useCurriculum, useLearningPaths, useMastery, useMasteryHistory, useSessions } from "@/hooks/useData";
import { EmptyState, ErrorState, GlassCard, PageSkeleton } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

const axis = { fontSize: 11 };

export default function HistoryPage() {
  const { idx, isLoading, error, refetch } = useCurriculum();
  const sessions = useSessions();
  const answers = useAnswers();
  const history = useMasteryHistory();
  const mastery = useMastery();
  const paths = useLearningPaths();

  const progression = useMemo(() => progressionBySession(history.data ?? []).map((p, i) => ({ ...p, label: `#${i + 1}`, avgPct: Math.round(p.avgMastery * 100) })), [history.data]);
  const weekly = useMemo(() => weeklyActivity(answers.data ?? []), [answers.data]);
  const subjectProgress = useMemo(() => {
    if (!idx) return [];
    const status = new Map((mastery.data ?? []).map((m) => [m.conceptId, m.status]));
    return idx.curriculum.subjects.map((s) => {
      const cs = idx.curriculum.concepts.filter((c) => c.subjectId === s.id);
      return {
        subject: s.name,
        Mastered: cs.filter((c) => status.get(c.id) === "mastered").length,
        Shaky: cs.filter((c) => status.get(c.id) === "shaky").length,
        Gaps: cs.filter((c) => status.get(c.id) === "gap").length,
      };
    });
  }, [idx, mastery.data]);

  if (isLoading || sessions.isLoading || answers.isLoading || history.isLoading || mastery.isLoading || paths.isLoading) return <PageSkeleton />;
  if (error || !idx) return <ErrorState message="Couldn't load your history." onRetry={() => refetch()} />;
  if (sessions.isError || answers.isError || history.isError || mastery.isError || paths.isError) {
    return <ErrorState message="Some history data couldn't be loaded. Check your connection and try again." onRetry={() => { sessions.refetch(); answers.refetch(); history.refetch(); mastery.refetch(); paths.refetch(); }} />;
  }

  const list = sessions.data ?? [];
  const nm = (id: string) => idx.byId.get(id)?.name ?? "Unknown";

  return (
    <div className="space-y-6">
      <header><p className="label-mono">Progress</p><h1 className="mt-1 text-3xl font-bold">History &amp; analytics</h1></header>

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard>
          <h2 className="font-semibold">Mastery progression</h2><p className="text-xs text-muted-fg">Average mastery of concepts measured in each session</p>
          {progression.length === 0 ? <div className="mt-3"><EmptyState title="No data yet" description="Complete a diagnosis to see progression." /></div> : (
            <div className="mt-3 h-56" role="img" aria-label="Line chart of average mastery per session"><ResponsiveContainer><LineChart data={progression}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" /><XAxis dataKey="label" {...axis} /><YAxis domain={[0, 100]} unit="%" width={40} {...axis} /><Tooltip /><Line dataKey="avgPct" name="Avg mastery" stroke="#2c99d6" strokeWidth={2.5} dot /></LineChart></ResponsiveContainer></div>
          )}
        </GlassCard>
        <GlassCard>
          <h2 className="font-semibold">Knowledge gap reduction</h2><p className="text-xs text-muted-fg">Concepts currently in gap vs mastered, after each session</p>
          {progression.length === 0 ? <div className="mt-3"><EmptyState title="No data yet" /></div> : (
            <div className="mt-3 h-56" role="img" aria-label="Line chart of gaps and mastered concepts over sessions"><ResponsiveContainer><LineChart data={progression}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" /><XAxis dataKey="label" {...axis} /><YAxis allowDecimals={false} width={28} {...axis} /><Tooltip /><Legend /><Line dataKey="gapsAfter" name="Gaps" stroke="#eb2f33" strokeWidth={2.5} /><Line dataKey="masteredAfter" name="Mastered" stroke="#16a34a" strokeWidth={2.5} /></LineChart></ResponsiveContainer></div>
          )}
        </GlassCard>
        <GlassCard>
          <h2 className="font-semibold">Weekly learning activity</h2><p className="text-xs text-muted-fg">Questions answered and correct per week</p>
          {weekly.length === 0 ? <div className="mt-3"><EmptyState title="No activity yet" /></div> : (
            <div className="mt-3 h-56" role="img" aria-label="Bar chart of weekly answers"><ResponsiveContainer><BarChart data={weekly}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" /><XAxis dataKey="week" tickFormatter={(w: string) => formatDate(w).slice(0, 6)} {...axis} /><YAxis allowDecimals={false} width={28} {...axis} /><Tooltip /><Legend /><Bar dataKey="answers" name="Answered" fill="#2c99d6" radius={[6, 6, 0, 0]} /><Bar dataKey="correct" name="Correct" fill="#16a34a" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
          )}
        </GlassCard>
        <GlassCard>
          <h2 className="font-semibold">Subject-wise progress</h2><p className="text-xs text-muted-fg">Concepts by current status</p>
          {(mastery.data?.length ?? 0) === 0 ? <div className="mt-3"><EmptyState title="Nothing assessed yet" /></div> : (
            <div className="mt-3 h-56" role="img" aria-label="Stacked bar chart of concept status per subject"><ResponsiveContainer><BarChart data={subjectProgress}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" /><XAxis dataKey="subject" {...axis} /><YAxis allowDecimals={false} width={28} {...axis} /><Tooltip /><Legend /><Bar dataKey="Mastered" stackId="a" fill="#16a34a" /><Bar dataKey="Shaky" stackId="a" fill="#f59e0b" /><Bar dataKey="Gaps" stackId="a" fill="#eb2f33" /></BarChart></ResponsiveContainer></div>
          )}
        </GlassCard>
      </div>

      <GlassCard>
        <h2 className="font-semibold">Diagnostic sessions</h2>
        {list.length === 0 ? (
          <div className="mt-3"><EmptyState title="No sessions yet" description="Your diagnoses will be listed here." action={<Link to="/diagnose" className="btn-primary">Start diagnosing</Link>} /></div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="label-mono"><tr><th className="py-2 pr-3">Date</th><th className="pr-3">Target</th><th className="pr-3">Root cause</th><th className="pr-3">Score</th><th className="pr-3">Status</th><th /></tr></thead>
              <tbody className="divide-y hairline">
                {list.map((s) => {
                  const score = sessionScore(answers.data ?? [], s.id);
                  const path = paths.data?.find((p) => p.sessionId === s.id);
                  return (
                    <tr key={s.id}>
                      <td className="py-3 pr-3 font-mono text-xs">{formatDate(s.startedAt)}</td>
                      <td className="pr-3 font-medium">{nm(s.targetConceptId)}</td>
                      <td className="pr-3">{s.rootCauseIds.length ? s.rootCauseIds.map(nm).join(", ") : "—"}</td>
                      <td className="pr-3 font-mono text-xs">{score ? `${score.correct}/${score.total}` : "—"}</td>
                      <td className="pr-3 capitalize">{s.status.replace("_", " ")}</td>
                      <td className="space-x-3 whitespace-nowrap text-right">
                        {s.status !== "abandoned" && <Link className="font-semibold text-brand hover:underline" to={`/diagnose/${s.id}`}>{s.status === "in_progress" ? "Resume" : "Report"}</Link>}
                        {path && <Link className="font-semibold text-brand hover:underline" to={`/learning-path/${path.id}`}>Path</Link>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
