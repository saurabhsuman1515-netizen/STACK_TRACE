import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, X } from "lucide-react";
import { repo, type AnswerResult, type LearningPath, type PublicQuestion } from "@/lib/data";
import { ancestorsOf } from "@/lib/graph/dag";
import {
  buildResult, createSession, currentQuestion, recordAnswer, type DiagnosisResult, type QuestionBank, type SessionState,
} from "@/lib/diagnostic/engine";
import { clearPendingAnswer, readPendingAnswer, retrySubmitAnswer, savePendingAnswer } from "@/lib/diagnostic/sessionRecovery";
import { useCurriculum } from "@/hooks/useData";
import { useAuth } from "@/context/AuthContext";
import { trackDiagnosisCompleted } from "@/lib/monitoring";
import { useToast } from "@/context/ToastContext";
import { Dialog, ErrorState, GlassCard, PageSkeleton, ProgressBar } from "@/components/ui/primitives";
import { QuestionCard } from "@/components/diagnostic/QuestionCard";
import { RootCauseReveal } from "@/components/diagnostic/RootCauseReveal";
import type { CurriculumIndex } from "@/lib/curriculum";

export default function DiagnoseSessionPage() {
  const { sessionId = "" } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const quickRetest = params.get("quick") === "1";
  const reviewId = params.get("review");
  const returnPathId = params.get("path");
  const { idx, isLoading: curLoading, error: curError, refetch: refetchCurriculum } = useCurriculum();
  const sessionQ = useQuery({ queryKey: ["session", sessionId], queryFn: () => repo.getSession(sessionId), enabled: !!sessionId });

  if (curLoading || sessionQ.isLoading) return <PageSkeleton />;
  if (curError || !idx) return <ErrorState message="The curriculum couldn't be loaded. Check your connection and try again." onRetry={() => refetchCurriculum()} />;
  if (sessionQ.error) return <ErrorState message="This session couldn't be loaded." onRetry={() => sessionQ.refetch()} />;
  const session = sessionQ.data;
  if (!session) return <ErrorState message="Session not found. It may belong to a different account." onRetry={() => sessionQ.refetch()} />;

  if (session.status === "completed" && quickRetest && session.summary.result) {
    return <RetestResult idx={idx} result={session.summary.result} pathId={returnPathId} />;
  }
  if (session.status === "completed") return <CompletedView idx={idx} sessionId={session.id} result={session.summary.result} />;
  if (session.status === "abandoned") return <ErrorState message="This diagnosis was abandoned. Start a new one from the Diagnose page." onRetry={() => navigate("/diagnose")} />;
  return <Runner idx={idx} sessionId={session.id} targetId={session.targetConceptId} threshold={session.threshold} qpc={session.questionsPerConcept} quickRetest={quickRetest} reviewId={reviewId} returnPathId={returnPathId} />;
}

function RetestResult({ idx, result, pathId }: { idx: CurriculumIndex; result: DiagnosisResult; pathId: string | null }) {
  const target = idx.byId.get(result.targetId);
  const assessed = result.assessed.find((item) => item.conceptId === result.targetId);
  return (
    <GlassCard className="mx-auto max-w-xl">
      <p className="label-mono">Concept re-test complete</p>
      <h1 className="mt-1 text-2xl font-bold">{target?.name ?? "Your concept"} progress updated</h1>
      <p className="mt-3 text-sm text-muted-fg">Your new result was added to mastery history. This is an evidence-based estimate from a short quiz.</p>
      {assessed && <p className="mt-4 font-medium">Estimated mastery: {Math.round((assessed.mastery ?? 0) * 100)}% · {assessed.confidence} confidence</p>}
      {pathId && <Link className="btn-outline mt-5" to={`/learning-path/${pathId}`}>Return to learning path</Link>}
    </GlassCard>
  );
}

function CompletedView({ idx, sessionId, result }: { idx: CurriculumIndex; sessionId: string; result?: DiagnosisResult }) {
  const paths = useQuery({ queryKey: ["paths-for-session", sessionId], queryFn: () => repo.listLearningPaths() });
  if (paths.isLoading) return <PageSkeleton />;
  if (paths.isError) return <ErrorState message="Your report is ready, but its learning path couldn't be loaded." onRetry={() => paths.refetch()} />;
  if (!result) return <ErrorState message="This session has no saved report." />;
  const path = paths.data?.find((p) => p.sessionId === sessionId) ?? null;
  return <RootCauseReveal idx={idx} result={result} pathId={path?.id} path={path} sessionId={sessionId} />;
}

interface RunnerProps { idx: CurriculumIndex; sessionId: string; targetId: string; threshold: number; qpc: number; quickRetest: boolean; reviewId: string | null; returnPathId: string | null }

function Runner({ idx, sessionId, targetId, threshold, qpc, quickRetest, reviewId, returnPathId }: RunnerProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();

  // Questions for the target and every transitive prerequisite, fetched once.
  const conceptIds = useMemo(() => quickRetest ? [targetId] : [targetId, ...ancestorsOf(idx.graph, targetId)], [idx, quickRetest, targetId]);
  const bankQ = useQuery({ queryKey: ["bank", targetId, quickRetest], queryFn: () => repo.getQuestions(conceptIds), staleTime: 5 * 60_000 });
  const savedQ = useQuery({ queryKey: ["session-answers", sessionId], queryFn: () => repo.getSessionAnswers(sessionId), staleTime: 0, gcTime: 0 });
  const recentQ = useQuery({
    queryKey: ["recent-question-ids", user?.id, sessionId],
    queryFn: () => repo.getRecentQuestionIds(user!.id, 40, sessionId),
    enabled: !!user,
    staleTime: 60_000,
  });

  const questionById = useMemo(() => new Map<string, PublicQuestion>((bankQ.data ?? []).map((q) => [q.id, q])), [bankQ.data]);
  const bank = useMemo<QuestionBank>(() => {
    const b: QuestionBank = {};
    for (const q of bankQ.data ?? []) (b[q.conceptId] ??= []).push({ id: q.id, conceptId: q.conceptId, difficulty: q.difficulty });
    return b;
  }, [bankQ.data]);

  const [state, setState] = useState<SessionState | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<AnswerResult | null>(null);
  const [pending, setPending] = useState<SessionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [restoreError, setRestoreError] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [abandoning, setAbandoning] = useState(false);
  const [abandonError, setAbandonError] = useState(false);
  const [emptyRetest, setEmptyRetest] = useState(false);
  const [reportingQuestionId, setReportingQuestionId] = useState<string | null>(null);
  const [reportedQuestionIds, setReportedQuestionIds] = useState<Set<string>>(new Set());
  const [report, setReport] = useState<{ result: DiagnosisResult; pathId: string | null; path: LearningPath | null } | null>(null);
  const initialised = useRef(false);
  const finishStarted = useRef(false);
  const submitLock = useRef(false);
  const reportLock = useRef(false);

  // Build (or rebuild, when resuming) engine state from the saved answers. Replay is deterministic.
  useEffect(() => {
    if (initialised.current || !bankQ.data || !savedQ.data || !recentQ.data) return;
    initialised.current = true;
    const savedQuestionIds = new Set(savedQ.data.map((answer) => answer.questionId));
    const recentForReplay = recentQ.data.filter((questionId) => !savedQuestionIds.has(questionId));
    let s = createSession(idx.graph, targetId, bank, {
      masteryThreshold: threshold,
      questionsPerConcept: quickRetest ? 3 : qpc,
      adaptiveStopping: !quickRetest,
      tracePrerequisites: !quickRetest,
    }, recentForReplay);
    for (const a of savedQ.data) s = recordAnswer(idx.graph, s, bank, a.questionId, a.isCorrect);
    if (quickRetest && s.finished && Object.keys(s.assessed).length === 0) {
      setEmptyRetest(true);
      return;
    }
    setState(s);
    try {
      const savedIntent = readPendingAnswer(sessionId);
      if (savedIntent && savedQ.data.some((a) => a.questionId === savedIntent.questionId)) {
        clearPendingAnswer(sessionId);
      } else if (savedIntent && currentQuestion(s)?.id === savedIntent.questionId) {
        setSelected(savedIntent.selectedIndex);
        setSubmitError(true);
      }
    } catch {
      setRestoreError(true);
    }
  }, [bankQ.data, savedQ.data, recentQ.data, idx, targetId, bank, threshold, qpc, quickRetest, sessionId]);

  const finish = useCallback(async (final: SessionState) => {
    setFinishing(true);
    setFinishError(null);
    try {
      // Make sure every assessed concept has its server-computed mastery stored (idempotent).
      for (const conceptId of Object.keys(final.assessed)) await repo.recordConceptMastery(sessionId, conceptId);
      const result = buildResult(idx.graph, final);
      let pathId: string | null = null;
      if (!quickRetest && result.learningPath.length > 0) {
        const existingPath = (await repo.listLearningPaths()).find((p) => p.sessionId === sessionId);
        pathId = existingPath?.id ?? await repo.createLearningPath(sessionId, targetId, result.learningPath);
      }
      await repo.completeSession(sessionId, result.rootCauses, { result });
      const path = pathId ? await repo.getLearningPath(pathId) : null;
      if (reviewId) await repo.completeReview(reviewId);
      if (!quickRetest) trackDiagnosisCompleted();
      setReport({ result, pathId, path });
      await Promise.all(["mastery", "mastery-history", "answers", "sessions", "paths", "due-reviews"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      qc.invalidateQueries({ queryKey: ["session", sessionId] });
    } catch {
      finishStarted.current = false;
      setFinishError("We couldn't save your results. Check your connection and try again.");
    } finally {
      setFinishing(false);
    }
  }, [idx, qc, quickRetest, reviewId, sessionId, targetId]);

  useEffect(() => {
    if (state?.finished && !finishStarted.current) {
      finishStarted.current = true;
      void finish(state);
    }
  }, [state, finish]);

  const question = state ? currentQuestion(state) : null;
  const pubQuestion = question ? questionById.get(question.id) : undefined;
  const concept = state?.currentConceptId ? idx.byId.get(state.currentConceptId) : undefined;
  const questionNumber = state?.currentConceptId
    ? state.answers.filter((answer) => answer.conceptId === state.currentConceptId).length + 1
    : 1;

  async function submit() {
    if (!state || !question || selected === null || submitLock.current || restoreError) return;
    submitLock.current = true;
    setBusy(true);
    setSubmitError(false);
    setReconnecting(false);
    let intentSaved = false;
    try {
      const savedIntent = readPendingAnswer(sessionId);
      const intent = savedIntent?.questionId === question.id
        ? savedIntent
        : { questionId: question.id, selectedIndex: selected };
      savePendingAnswer(sessionId, intent);
      intentSaved = true;
      setSelected(intent.selectedIndex);

      const res = await retrySubmitAnswer(
        () => repo.submitAnswer(sessionId, intent.questionId, intent.selectedIndex),
        () => setReconnecting(true),
      );
      clearPendingAnswer(sessionId);
      const next = recordAnswer(idx.graph, state, bank, question.id, res.isCorrect);
      // If this answer finished a concept, store its server-computed mastery now.
      const justAssessed = Object.keys(next.assessed).find((id) => !(id in state.assessed));
      if (justAssessed) {
        try { await repo.recordConceptMastery(sessionId, justAssessed); }
        catch { toast.show("Your answer was saved. Progress will be reconciled when the report is saved.", "error"); }
      }
      setFeedback(res);
      setPending(next);
    } catch {
      if (intentSaved) setSubmitError(true);
      else setRestoreError(true);
    } finally {
      submitLock.current = false;
      setBusy(false);
      setReconnecting(false);
    }
  }

  function next() {
    if (!pending) return;
    setState(pending);
    setPending(null);
    setFeedback(null);
    setSelected(null);
  }

  async function abandon() {
    if (abandoning) return;
    setAbandoning(true);
    setAbandonError(false);
    try {
      await repo.abandonSession(sessionId);
      await qc.invalidateQueries({ queryKey: ["sessions"] });
      navigate("/diagnose");
    } catch {
      setAbandonError(true);
    } finally {
      setAbandoning(false);
    }
  }

  async function reportBadQuestion() {
    if (!question || reportLock.current || reportedQuestionIds.has(question.id)) return;
    reportLock.current = true;
    setReportingQuestionId(question.id);
    try {
      await repo.reportQuestion(question.id);
      setReportedQuestionIds((ids) => new Set(ids).add(question.id));
      toast.show("Thanks. This question was reported for review.", "success");
    } catch {
      toast.show("Couldn't report this question. Check your connection and try again.", "error");
    } finally {
      reportLock.current = false;
      setReportingQuestionId(null);
    }
  }

  if (report) return quickRetest
    ? <RetestResult idx={idx} result={report.result} pathId={returnPathId} />
    : <RootCauseReveal idx={idx} result={report.result} pathId={report.pathId} path={report.path} sessionId={sessionId} />;
  if (bankQ.isLoading || savedQ.isLoading || recentQ.isLoading) return <PageSkeleton />;
  if (bankQ.error || savedQ.error || recentQ.error) return <ErrorState message="Couldn't load your diagnosis data. Check your connection and try again." onRetry={() => { bankQ.refetch(); savedQ.refetch(); recentQ.refetch(); }} />;
  if (emptyRetest) return (
    <GlassCard className="mx-auto max-w-xl">
      <h1 className="text-xl font-semibold">Not enough new questions yet</h1>
      <p className="mt-2 text-sm text-muted-fg">All available questions for this concept were seen recently, so this re-test cannot be completed without repeating them.</p>
      <Link className="btn-outline mt-4" to={returnPathId ? `/learning-path/${returnPathId}` : "/diagnose"}>{returnPathId ? "Return to learning path" : "Choose another concept"}</Link>
    </GlassCard>
  );
  if (!state) return <PageSkeleton />;

  if (state.finished || finishing || finishError) {
    return (
      <GlassCard className="mx-auto max-w-lg text-center">
        {finishError ? (
          <>
            <p className="font-semibold">We couldn't save your results.</p>
            <p className="mt-1 text-sm text-muted-fg">{finishError}</p>
            <button className="btn-primary mt-4" onClick={() => { finishStarted.current = true; void finish(state); }}>Try again</button>
          </>
        ) : (
          <><p className="label-mono">Tracing prerequisites</p><p className="mt-2 text-lg font-semibold">Building your StackTrace…</p><div className="mt-4"><ProgressBar value={0.9} label="Saving results" /></div></>
        )}
      </GlassCard>
    );
  }

  const target = idx.byId.get(targetId);
  const assessedCount = Object.keys(state.assessed).length;
  const remainingConcepts = state.queue.length;
  const answeredInConcept = state.answers.filter((answer) => answer.conceptId === state.currentConceptId).length + (feedback ? 1 : 0);
  const progress = (assessedCount + Math.min(1, answeredInConcept / qpc)) / Math.max(1, assessedCount + 1 + remainingConcepts);

  if (!question || !pubQuestion || !concept) return <ErrorState message="A question went missing from the bank. Please exit and start again." onRetry={() => navigate("/diagnose")} />;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="label-mono">Tracing back from {target?.name}</p>
          <h1 className="mt-1 text-2xl font-bold">{concept.name}</h1>
          <p className="mt-0.5 font-mono text-xs text-muted-fg">{idx.curriculum.subjects.find((subject) => subject.id === concept.subjectId)?.name ?? "Subject"} · Semester {concept.semester}</p>
        </div>
        <button className="btn-ghost !px-2.5" aria-label="Exit diagnosis" onClick={() => setExitOpen(true)}><X className="h-5 w-5" /></button>
      </div>

      <div className="mb-1 flex items-center justify-between text-xs text-muted-fg">
        <span>Question {questionNumber} of up to {qpc}</span>
        <span>{assessedCount} concept{assessedCount === 1 ? "" : "s"} assessed</span>
      </div>
      <ProgressBar value={progress} label="Diagnosis progress" />

      <GlassCard className="mt-5">
      <QuestionCard
        question={pubQuestion}
        selected={selected}
        feedback={feedback}
        disabled={busy || submitError || restoreError}
        onSelect={setSelected}
        reported={reportedQuestionIds.has(question.id)}
        reporting={reportingQuestionId === question.id}
        onReport={reportBadQuestion}
      />
      {reconnecting && <p role="status" className="mt-4 text-sm text-muted-fg">Reconnecting… retrying your saved answer.</p>}
      {submitError && <p role="alert" className="mt-4 text-sm text-alert">We couldn't confirm your answer. Your choice is saved on this device; retry it when you're connected.</p>}
      {restoreError && <p role="alert" className="mt-4 text-sm text-alert">We couldn't restore your saved answer. Check this browser's storage settings before continuing.</p>}
        <div className="mt-6 flex justify-end">
          {!feedback ? (
          <button className="btn-primary" disabled={selected === null || busy || restoreError} onClick={submit}>{busy ? "Checking…" : submitError ? "Retry saved answer" : "Submit answer"}</button>
          ) : (
            <button className="btn-primary" onClick={next} autoFocus>{pending?.finished ? "See my StackTrace" : "Next"} <ArrowRight className="h-4 w-4" /></button>
          )}
        </div>
      </GlassCard>
      <p className="mt-3 text-center text-xs text-muted-fg">Answers are checked on the server. Results are an estimate, not a verdict.</p>

      <Dialog open={exitOpen} onClose={() => setExitOpen(false)} title="Leave this diagnosis?">
        <p className="text-sm text-muted-fg">Your answers so far are saved. You can resume later from your history, or abandon this diagnosis.</p>
        {abandonError && <p role="alert" className="mt-3 text-sm text-alert">We couldn't abandon this diagnosis. Check your connection and try again.</p>}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <button className="btn-primary" onClick={() => setExitOpen(false)}>Keep going</button>
          <button className="btn-outline" onClick={() => navigate("/dashboard")}>Leave and resume later</button>
          <button className="btn-danger" disabled={abandoning} onClick={abandon}>{abandoning ? "Abandoning…" : "Abandon"}</button>
        </div>
      </Dialog>
    </div>
  );
}
