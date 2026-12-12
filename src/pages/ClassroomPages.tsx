import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, GlassCard, PageSkeleton } from "@/components/ui/primitives";
import { useToast } from "@/context/ToastContext";
import { useProfile } from "@/hooks/useData";
import { repo } from "@/lib/data";

export function ClassesPage() {
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);

  async function joinClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    setJoined(false);
    try {
      await repo.joinClass(code);
      setJoined(true);
      setCode("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header><p className="label-mono">Learning together</p><h1 className="mt-1 text-3xl font-bold">Join a class</h1></header>
      <GlassCard>
        <p className="text-sm text-muted-fg">Enter the class code shared by your instructor. Your progress is visible only to instructors of classes you join.</p>
        <form className="mt-5 space-y-3" onSubmit={joinClass}>
          <label className="block text-sm font-medium" htmlFor="class-code">Class code</label>
          <input id="class-code" className="input font-mono uppercase" maxLength={10} value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" required />
          {error && <p role="alert" className="text-sm text-alert">We couldn't join that class. Check the code and your account, then try again.</p>}
          {joined && <p role="status" className="text-sm text-mastered">You're in. Your instructor can now see your class progress.</p>}
          <button className="btn-primary" disabled={busy || code.trim().length < 10}>{busy ? "Joining…" : "Join class"}</button>
        </form>
      </GlassCard>
    </div>
  );
}

export function InstructorPage() {
  const profileQuery = useProfile();
  const profile = profileQuery.data;
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState(false);
  const classesQuery = useQuery({
    queryKey: ["instructor-classes"],
    queryFn: () => repo.listInstructorClasses(),
    enabled: profile?.role === "instructor",
  });
  const progressQuery = useQuery({
    queryKey: ["class-progress", selectedId],
    queryFn: () => repo.getClassProgress(selectedId),
    enabled: !!selectedId && profile?.role === "instructor",
  });

  if (profileQuery.isLoading) return <PageSkeleton />;
  if (profileQuery.isError) return <ErrorState message="We couldn't verify instructor access. Try again." onRetry={() => profileQuery.refetch()} />;
  if (profile?.role !== "instructor") {
    return <GlassCard className="mx-auto max-w-xl"><h1 className="text-xl font-semibold">Instructor access required</h1><p className="mt-2 text-sm text-muted-fg">Instructor accounts are provisioned by a StackTrace administrator. Your role cannot be changed from this page.</p></GlassCard>;
  }
  if (classesQuery.isLoading) return <PageSkeleton />;
  if (classesQuery.isError) return <ErrorState message="Your classes couldn't be loaded." onRetry={() => classesQuery.refetch()} />;

  async function createClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setCreateError(false);
    try {
      const created = await repo.createInstructorClass(name);
      await queryClient.invalidateQueries({ queryKey: ["instructor-classes"] });
      setName("");
      setSelectedId(created.id);
      toast.show("Class created. Share its code with your students.", "success");
    } catch {
      setCreateError(true);
    } finally {
      setBusy(false);
    }
  }

  const classes = classesQuery.data ?? [];
  const progress = progressQuery.data ?? [];
  const weakCounts = new Map<string, { name: string; count: number }>();
  for (const student of progress) {
    for (const concept of student.weakConcepts) {
      const entry = weakCounts.get(concept.conceptId) ?? { name: concept.conceptName, count: 0 };
      entry.count++;
      weakCounts.set(concept.conceptId, entry);
    }
  }
  const aggregateWeak = [...weakCounts.values()].sort((a, b) => b.count - a.count);

  return (
    <div className="space-y-6">
      <header><p className="label-mono">Teaching</p><h1 className="mt-1 text-3xl font-bold">Instructor dashboard</h1><p className="mt-1 text-sm text-muted-fg">View class-level learning signals without changing students' answers or mastery.</p></header>
      <GlassCard>
        <h2 className="font-semibold">Create a class</h2>
        <form className="mt-4 flex flex-wrap gap-3" onSubmit={createClass}>
          <label className="sr-only" htmlFor="new-class-name">Class name</label>
          <input id="new-class-name" className="input min-w-56 flex-1" minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Data Structures — Spring" required />
          <button className="btn-primary" disabled={busy}>{busy ? "Creating…" : "Create class"}</button>
        </form>
        {createError && <p role="alert" className="mt-3 text-sm text-alert">We couldn't create the class. Check your connection and try again.</p>}
      </GlassCard>
      <section>
        <h2 className="mb-3 text-xl font-semibold">Your classes</h2>
        {classes.length === 0 ? <GlassCard><p className="text-sm text-muted-fg">No classes yet. Create one to invite students with a private join code.</p></GlassCard> : (
          <div className="grid gap-3 sm:grid-cols-2">{classes.map((item) => (
            <button key={item.id} className={`glass rounded-2xl p-4 text-left ${selectedId === item.id ? "border-brand ring-2 ring-brand/30" : ""}`} onClick={() => setSelectedId(item.id)}>
              <span className="block font-semibold">{item.name}</span><span className="mt-2 block font-mono text-lg tracking-widest">{item.code}</span><span className="mt-1 block text-xs text-muted-fg">Share this code with your students</span>
            </button>
          ))}</div>
        )}
      </section>
      {selectedId && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">Class progress</h2>
          {progressQuery.isLoading ? <PageSkeleton /> : progressQuery.isError ? <ErrorState message="This class's progress couldn't be loaded." onRetry={() => progressQuery.refetch()} /> : (
            <div className="space-y-4">
              <GlassCard>
                <h3 className="font-semibold">Common concepts to revisit</h3>
                {aggregateWeak.length ? <ul className="mt-3 space-y-2 text-sm">{aggregateWeak.map((entry) => <li key={entry.name} className="flex justify-between gap-3"><span>{entry.name}</span><span className="text-muted-fg">{entry.count} student{entry.count === 1 ? "" : "s"}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted-fg">No weak concepts are recorded for this class yet.</p>}
              </GlassCard>
              <GlassCard>
                <h3 className="font-semibold">Student progress</h3>
                {progress.length ? <div className="mt-3 divide-y divide-slate-500/15">{progress.map((student) => (
                  <article key={student.studentId} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap justify-between gap-2"><h4 className="font-medium">{student.studentName}</h4><span className="text-sm text-muted-fg">{student.assessedConcepts} concepts assessed · {Math.round(student.averageMastery * 100)}% average mastery</span></div>
                    <p className="mt-1 text-sm text-muted-fg">{student.weakConcepts.length ? `Needs review: ${student.weakConcepts.map((concept) => concept.conceptName).join(", ")}` : "No recorded weak concepts."}</p>
                  </article>
                ))}</div> : <p className="mt-2 text-sm text-muted-fg">Students who join with the code will appear here after their first diagnosis.</p>}
              </GlassCard>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
