import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Activity, AlertTriangle, CheckCircle2, Stethoscope, TrendingUp } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { sampleMastery } from "@/lib/curriculum";
import { useAnswers, useCurriculum, useDueReviews, useLearningPaths, useMastery, useProfile, useSessions } from "@/hooks/useData";
import { EmptyState, ErrorState, GlassCard, PageSkeleton, ProgressBar, StatusBadge } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";
import { studyRhythm, weeklyActivity } from "@/lib/analytics";

function Stat({ label, value, icon, tone }: { label: string; value: number; icon: React.ReactNode; tone: string }) {
  return (
    <GlassCard className="!p-4">
      <div className="flex items-center justify-between"><p className="label-mono">{label}</p><span className={tone}>{icon}</span></div>
      <p className="mt-2 font-display text-3xl font-bold">{value}</p>
    </GlassCard>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const profile = useProfile();
  const { idx, isLoading, error, refetch } = useCurriculum();
  const mastery = useMastery();
  const sessions = useSessions();
  const answers = useAnswers();
  const paths = useLearningPaths();
  const [sample, setSample] = useState(false);
  const dueBefore = useMemo(() => {
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    return endOfToday.toISOString();
  }, []);
  const reviews = useDueReviews(dueBefore);

  const records = useMemo(() => (sample && idx ? sampleMastery(idx) : mastery.data ?? []), [sample, idx, mastery.data]);
  const weekly = useMemo(() => weeklyActivity(answers.data ?? []), [answers.data]);
  const rhythm = useMemo(() => studyRhythm(answers.data ?? [], paths.data ?? []), [answers.data, paths.data]);

  if (isLoading || profile.isLoading || mastery.isLoading || sessions.isLoading || answers.isLoading || paths.isLoading || reviews.isLoading) return <PageSkeleton />;
  if (error || !idx) return <ErrorState message="Couldn't load your dashboard. Check your connection and try again." onRetry={() => refetch()} />;
  if (profile.isError || mastery.isError || sessions.isError || answers.isError || paths.isError || reviews.isError) {
    return <ErrorState message="Some dashboard data couldn't be loaded. Check your connection and try again." onRetry={() => { profile.refetch(); mastery.refetch(); sessions.refetch(); answers.refetch(); paths.refetch(); reviews.refetch(); }} />;
  }

  const total = idx.curriculum.concepts.length;
  const mastered = records.filter((r) => r.status === "mastered").length;
  const shaky = records.filter((r) => r.status === "shaky").length;
  const gaps = records.filter((r) => r.status === "gap").length;
  const allSessions = sessions.data ?? [];
  const active = allSessions.filter((s) => s.status === "in_progress");
  const recent = allSessions.filter((s) => s.status === "completed").slice(0, 4);
  const openPath = (paths.data ?? []).find((p) => p.items.some((i) => !i.completed));
  const nextItem = openPath?.items.find((i) => !i.completed);
  const recommended = records.filter((r) => r.status === "gap").sort((a, b) => a.mastery - b.mastery).slice(0, 3);
  const assessed = new Set(records.map((r) => r.conceptId));
  const unassessed = idx.curriculum.concepts.filter((c) => !assessed.has(c.id)).slice(0, 3);
  const name = profile.data?.fullName || user?.email || "Student";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-mono">{profile.data ? `Semester ${profile.data.semester} · ${profile.data.branch}` : ""}</p>
          <h1 className="mt-1 text-3xl font-bold">Welcome back, {name.split(" ")[0]}</h1>
          <p className="text-sm text-muted-fg">{active.length} active diagnostic session{active.length === 1 ? "" : "s"} · {mastered} of {total} concepts mastered</p>
        </div>
        <Link to="/diagnose" className="btn-primary"><Stethoscope className="h-4 w-4" />Quick diagnose</Link>
      </header>

      {sample && <p role="note" className="rounded-xl bg-shaky/15 p-3 text-sm">Showing <strong>sample data</strong> for preview. It is not saved and not yours.</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Concepts mastered" value={mastered} icon={<CheckCircle2 className="h-5 w-5" />} tone="text-mastered" />
        <Stat label="To improve" value={shaky} icon={<TrendingUp className="h-5 w-5" />} tone="text-shaky" />
        <Stat label="Knowledge gaps" value={gaps} icon={<AlertTriangle className="h-5 w-5" />} tone="text-alert" />
        <Stat label="Diagnostic sessions" value={sample ? 4 : allSessions.length} icon={<Activity className="h-5 w-5" />} tone="text-brand" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <h2 className="text-lg font-semibold">Continue learning</h2>
          {active[0] ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">Diagnosis in progress: <strong>{idx.byId.get(active[0].targetConceptId)?.name}</strong></p>
              <Link to={`/diagnose/${active[0].id}`} className="btn-outline">Resume <ArrowRight className="h-4 w-4" /></Link>
            </div>
          ) : openPath && nextItem ? (
            <div className="mt-3 space-y-3">
              <p className="text-sm">Next on your path to <strong>{idx.byId.get(openPath.targetConceptId)?.name}</strong>: <strong>{idx.byId.get(nextItem.conceptId)?.name}</strong></p>
              <ProgressBar value={openPath.items.filter((i) => i.completed).length / openPath.items.length} label="Path progress" tone="green" />
              <Link to={`/learning-path/${openPath.id}`} className="btn-outline">Open path <ArrowRight className="h-4 w-4" /></Link>
            </div>
          ) : (
            <EmptyState title="Nothing in progress" description="Run a diagnosis to get a personalised learning path." action={<Link to="/diagnose" className="btn-primary">Start diagnosing</Link>} />
          )}
        </GlassCard>

        <GlassCard>
          <h2 className="text-lg font-semibold">Knowledge overview</h2>
          <div className="mt-3 space-y-2.5 text-sm">
            {([["Mastered", mastered, "green"], ["Shaky", shaky, "amber"], ["Gaps", gaps, "red"]] as const).map(([l, n, tone]) => (
              <div key={l}><div className="mb-1 flex justify-between"><span>{l}</span><span className="font-mono text-xs">{n}</span></div><ProgressBar value={total ? n / total : 0} tone={tone} label={l} /></div>
            ))}
            <p className="font-mono text-xs text-muted-fg">{total - assessed.size} of {total} not yet assessed</p>
          </div>
          <Link to="/knowledge-map" className="btn-outline mt-4 w-full">Open knowledge map</Link>
        </GlassCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard>
          <h2 className="text-lg font-semibold">Due today</h2>
          {(reviews.data ?? []).length === 0 ? (
            <div className="mt-3"><EmptyState title="No reviews due today" description="Your scheduled concept reviews will appear here when they are due." /></div>
          ) : (
            <ul className="mt-3 divide-y hairline">
              {(reviews.data ?? []).map((review) => (
                <li key={review.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span><span className="block font-medium">{idx.byId.get(review.conceptId)?.name ?? "Concept review"}</span><span className="text-xs text-muted-fg">{review.intervalDays}-day review</span></span>
                  <Link to={`/diagnose?concept=${review.conceptId}&review=${review.id}`} className="btn-outline">Review now</Link>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>

        <GlassCard>
          <h2 className="text-lg font-semibold">Study rhythm</h2>
          <p className="mt-1 text-sm text-muted-fg">{rhythm.currentStreak
            ? `${rhythm.currentStreak} consecutive study day${rhythm.currentStreak === 1 ? "" : "s"} through today`
            : "No study activity yet today"}</p>
          <div className="mt-4">
            <ProgressBar value={Math.min(1, rhythm.activeDaysThisWeek / rhythm.weeklyGoal)} label={`Weekly goal: ${rhythm.activeDaysThisWeek} of ${rhythm.weeklyGoal} study days in the past 7 days`} tone="green" />
          </div>
          <p className="mt-2 text-xs text-muted-fg">A study day means at least one answered quiz question or a completed path item. No activity is inferred.</p>
        </GlassCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard>
          <h2 className="text-lg font-semibold">Recent StackTraces</h2>
          {recent.length === 0 ? (
            <div className="mt-3"><EmptyState title="No completed diagnoses yet" description="Your root-cause reports will show up here." /></div>
          ) : (
            <ul className="mt-3 divide-y hairline">
              {recent.map((s) => (
                <li key={s.id}>
                  <Link to={`/diagnose/${s.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand">
                    <span><span className="block font-medium">{idx.byId.get(s.targetConceptId)?.name}</span><span className="text-xs text-muted-fg">{s.rootCauseIds.length ? `Root cause: ${s.rootCauseIds.map((id) => idx.byId.get(id)?.name).join(", ")}` : "No root cause found"}</span></span>
                    <span className="font-mono text-xs text-muted-fg">{formatDate(s.completedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>

        <GlassCard>
          <h2 className="text-lg font-semibold">Recommended concepts</h2>
          {recommended.length === 0 && unassessed.length === 0 ? (
            <div className="mt-3"><EmptyState title="You're all caught up" /></div>
          ) : (
            <ul className="mt-3 space-y-2">
              {recommended.map((r) => <li key={r.conceptId} className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{idx.byId.get(r.conceptId)?.name}</span><StatusBadge status="gap" /></li>)}
              {recommended.length === 0 && unassessed.map((c) => <li key={c.id} className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{c.name}</span><Link to={`/diagnose?concept=${c.id}`} className="text-sm text-brand hover:underline">Check it</Link></li>)}
            </ul>
          )}
        </GlassCard>
      </div>

      <GlassCard>
        <h2 className="text-lg font-semibold">Learning activity</h2>
        <p className="text-xs text-muted-fg">Questions answered per week</p>
        {weekly.length === 0 ? (
          <div className="mt-3"><EmptyState title="No activity yet" description="Answer diagnostic questions and your weekly activity will appear here." /></div>
        ) : (
          <div className="mt-3 h-56" role="img" aria-label="Area chart of questions answered per week">
            <ResponsiveContainer>
              <AreaChart data={weekly}>
                <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2c99d6" stopOpacity={0.4} /><stop offset="100%" stopColor="#2c99d6" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                <XAxis dataKey="week" tickFormatter={(w: string) => formatDate(w).slice(0, 6)} fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} width={28} />
                <Tooltip />
                <Area type="monotone" dataKey="answers" name="Answered" stroke="#2c99d6" fill="url(#g)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </GlassCard>

      <div className="flex items-center justify-between gap-3 text-xs text-muted-fg">
        <p>All numbers come from your saved diagnostic results.</p>
        {mastery.data?.length === 0 && <button className="underline" onClick={() => setSample((s) => !s)}>{sample ? "Hide sample data" : "Preview with sample data"}</button>}
      </div>
    </div>
  );
}
