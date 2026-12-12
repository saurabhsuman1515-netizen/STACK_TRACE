/**
 * Backward diagnostic engine (rule-based MVP).
 *
 * The engine is a pure state machine so it can be unit-tested and replayed:
 *   createSession -> (currentQuestion -> recordAnswer)* -> buildResult
 *
 * Traversal is breadth-first, moving backward along prerequisite edges
 * from the target concept. A concept whose estimated mastery is at or above
 * the threshold stops its branch; a weaker concept enqueues its prerequisites.
 *
 * IMPORTANT: results are evidence-based estimates from a short quiz, not
 * proof of understanding and not a guaranteed causal diagnosis.
 */
import { CurriculumGraph, topologicalSort } from "../graph/dag";

export interface EngineConfig {
  /** Mastery at or above this value passes the concept. */
  masteryThreshold: number;
  /** Mastery at or above this (but below threshold) is "shaky"; below is a gap. */
  shakyThreshold: number;
  /** Maximum questions asked per concept (1 to 5). */
  questionsPerConcept: number;
  /** Stop when two consecutive answers agree. */
  adaptiveStopping: boolean;
  /** Expand backward to prerequisites when a concept is weak. */
  tracePrerequisites: boolean;
}

export const DEFAULT_CONFIG: EngineConfig = {
  masteryThreshold: 0.7,
  shakyThreshold: 0.5,
  questionsPerConcept: 3,
  adaptiveStopping: true,
  tracePrerequisites: true,
};

export type MasteryStatus = "mastered" | "shaky" | "gap" | "unassessed";

export interface EngineQuestion {
  id: string;
  conceptId: string;
  /** 1 (easy) to 5 (hard); used as an evidence weight. */
  difficulty: number;
}

export interface AnswerRecord {
  questionId: string;
  conceptId: string;
  correct: boolean;
  difficulty: number;
}

export interface SessionState {
  targetId: string;
  config: EngineConfig;
  /** Recently answered question ids from earlier sessions, excluded from selection. */
  recentQuestionIds: string[];
  /** Concepts waiting to be assessed (BFS queue). */
  queue: string[];
  /** Every concept ever enqueued; prevents re-assessing shared prerequisites. */
  visited: string[];
  /** Concept currently being assessed, or null when finished. */
  currentConceptId: string | null;
  /** Questions chosen for the current concept, in order. */
  currentQuestions: EngineQuestion[];
  /** Concepts finished, with their mastery estimate. */
  assessed: Record<string, number>;
  /** Concepts that could not be assessed because no questions exist. */
  unassessable: string[];
  answers: AnswerRecord[];
  finished: boolean;
}

export type QuestionBank = Record<string, EngineQuestion[]>;

/**
 * Mastery estimate: difficulty-weighted accuracy smoothed with a neutral prior
 * (0.5 with weight 1) so that 2 or 3 answers never produce 0 or 1.
 * Results are rounded to the same precision as the trusted SQL computation.
 */
export function estimateMastery(answers: Pick<AnswerRecord, "correct" | "difficulty">[]): number {
  if (answers.length === 0) return 0.5;
  let weighted = 0;
  let total = 0;
  for (const a of answers) {
    const w = Math.max(1, Math.min(5, a.difficulty));
    total += w;
    if (a.correct) weighted += w;
  }
  return Math.round(((weighted + 0.5) / (total + 1)) * 1000) / 1000;
}

export function statusFor(mastery: number | undefined, config: EngineConfig): MasteryStatus {
  if (mastery === undefined) return "unassessed";
  if (mastery >= config.masteryThreshold) return "mastered";
  if (mastery >= config.shakyThreshold) return "shaky";
  return "gap";
}

function pickQuestion(pool: EngineQuestion[], excluded: Set<string>, preferredDifficulty: number): EngineQuestion | null {
  return pool
    .filter((q) => !excluded.has(q.id))
    .sort((a, b) => Math.abs(a.difficulty - preferredDifficulty) - Math.abs(b.difficulty - preferredDifficulty) || a.id.localeCompare(b.id))[0] ?? null;
}

function pickAdaptiveQuestion(
  pool: EngineQuestion[],
  excluded: Set<string>,
  previous: Pick<AnswerRecord, "correct" | "difficulty">,
): EngineQuestion | null {
  const remaining = pool.filter((q) => !excluded.has(q.id));
  const movingHarder = previous.correct;
  const directed = remaining.filter((q) => movingHarder ? q.difficulty > previous.difficulty : q.difficulty < previous.difficulty);
  const candidates = directed.length ? directed : remaining;
  const preferredDifficulty = Math.max(1, Math.min(5, previous.difficulty + (movingHarder ? 1 : -1)));
  return candidates
    .sort((a, b) => Math.abs(a.difficulty - preferredDifficulty) - Math.abs(b.difficulty - preferredDifficulty) || a.id.localeCompare(b.id))[0] ?? null;
}

function clampConfig(config: Partial<EngineConfig> | undefined): EngineConfig {
  const c = { ...DEFAULT_CONFIG, ...config };
  c.questionsPerConcept = Math.max(1, Math.min(5, Math.round(c.questionsPerConcept)));
  c.masteryThreshold = Math.max(0.05, Math.min(0.99, c.masteryThreshold));
  c.shakyThreshold = Math.min(c.shakyThreshold, c.masteryThreshold);
  return c;
}

/** Starts a session at the target concept. Throws if the target is unknown. */
export function createSession(
  graph: CurriculumGraph,
  targetId: string,
  bank: QuestionBank,
  config?: Partial<EngineConfig>,
  recentQuestionIds: string[] = [],
): SessionState {
  if (!graph.nodes.has(targetId)) throw new Error(`Unknown target concept: ${targetId}`);
  const state: SessionState = {
    targetId,
    config: clampConfig(config),
    recentQuestionIds: [...new Set(recentQuestionIds)],
    queue: [targetId],
    visited: [targetId],
    currentConceptId: null,
    currentQuestions: [],
    assessed: {},
    unassessable: [],
    answers: [],
    finished: false,
  };
  return advance(graph, state, bank);
}

/** Moves to the next assessable concept in the queue, or finishes the session. */
function advance(graph: CurriculumGraph, state: SessionState, bank: QuestionBank): SessionState {
  const s: SessionState = {
    ...state,
    queue: [...state.queue],
    visited: [...state.visited],
    unassessable: [...state.unassessable],
  };

  while (s.queue.length) {
    const id = s.queue.shift()!;
    const excluded = new Set([...s.recentQuestionIds, ...s.answers.map((a) => a.questionId)]);
    const q = pickQuestion(bank[id] ?? [], excluded, 3);
    if (!q) {
      // Cannot assess: be conservative and keep investigating its prerequisites.
      s.unassessable.push(id);
      enqueuePrereqs(graph, s, id);
      continue;
    }
    s.currentConceptId = id;
    s.currentQuestions = [q];
    return s;
  }
  s.currentConceptId = null;
  s.currentQuestions = [];
  s.finished = true;
  return s;
}

function enqueuePrereqs(graph: CurriculumGraph, s: SessionState, id: string) {
  for (const p of graph.prereqs.get(id) ?? []) {
    if (!s.visited.includes(p)) {
      s.visited.push(p);
      s.queue.push(p);
    }
  }
}

/** The next unanswered question for the current concept, or null. */
export function currentQuestion(state: SessionState): EngineQuestion | null {
  if (state.finished || !state.currentConceptId) return null;
  const answered = new Set(state.answers.map((a) => a.questionId));
  return state.currentQuestions.find((q) => !answered.has(q.id)) ?? null;
}

/**
 * Records one answer. Duplicate submissions for the same question are ignored.
 * When the last question of the concept is answered the engine estimates
 * mastery and decides whether to expand into prerequisites.
 */
export function recordAnswer(
  graph: CurriculumGraph,
  state: SessionState,
  bank: QuestionBank,
  questionId: string,
  correct: boolean,
): SessionState {
  if (state.finished || !state.currentConceptId) return state;
  const q = state.currentQuestions.find((x) => x.id === questionId);
  if (!q) return state; // not part of the current concept
  if (state.answers.some((a) => a.questionId === questionId)) return state; // duplicate

  const answers = [...state.answers, { questionId, conceptId: q.conceptId, correct, difficulty: q.difficulty }];
  let next: SessionState = { ...state, answers };

  const conceptId = state.currentConceptId;
  const conceptAnswers = answers.filter((a) => a.conceptId === conceptId);
  const lastTwo = conceptAnswers.slice(-2);
  const verdictClear = state.config.adaptiveStopping && lastTwo.length === 2 && lastTwo[0].correct === lastTwo[1].correct;
  const excluded = new Set([...state.recentQuestionIds, ...answers.map((a) => a.questionId)]);
  const nextQuestion = conceptAnswers.length < state.config.questionsPerConcept && !verdictClear
    ? pickAdaptiveQuestion(bank[conceptId] ?? [], excluded, conceptAnswers[conceptAnswers.length - 1])
    : null;
  if (nextQuestion) {
    return { ...next, currentQuestions: [...state.currentQuestions, nextQuestion] };
  }

  const mastery = estimateMastery(conceptAnswers);
  next = {
    ...next,
    assessed: { ...next.assessed, [conceptId]: mastery },
    visited: [...next.visited],
    queue: [...next.queue],
  };
  if (next.config.tracePrerequisites && mastery < next.config.masteryThreshold) enqueuePrereqs(graph, next, conceptId);
  return advance(graph, next, bank);
}

export interface DiagnosisItem {
  conceptId: string;
  mastery: number | null;
  status: MasteryStatus;
  confidence: ConfidenceLabel;
}

export type ConfidenceLabel = "low" | "medium" | "high";

export function confidenceFor(answers: Pick<AnswerRecord, "correct">[]): ConfidenceLabel {
  if (answers.length < 2) return "low";
  const correct = answers.filter((a) => a.correct).length;
  const consistency = Math.max(correct, answers.length - correct) / answers.length;
  if (consistency >= 0.8) return "high";
  if (consistency >= 2 / 3) return "medium";
  return "low";
}

export interface DiagnosisResult {
  targetId: string;
  threshold: number;
  assessed: DiagnosisItem[];
  passed: string[];
  needsRevision: string[];
  unassessable: string[];
  /** Weak concepts whose prerequisites were all passed (or that have none). Candidates, not proof. */
  rootCauses: string[];
  /** Topologically sorted minimal learning path (prerequisites first, target last). */
  learningPath: string[];
  /** For each root cause: the weak chain from it up to the target. */
  chains: Record<string, string[]>;
  /** True when the target itself passed, so no foundation work is indicated. */
  targetPassed: boolean;
}

/**
 * Builds the final report from a finished (or partially finished) session.
 * Concepts never assessed are not treated as weak.
 */
export function buildResult(graph: CurriculumGraph, state: SessionState): DiagnosisResult {
  const { config } = state;
  const items: DiagnosisItem[] = Object.entries(state.assessed).map(([conceptId, mastery]) => {
    const answers = state.answers.filter((answer) => answer.conceptId === conceptId);
    return { conceptId, mastery, status: statusFor(mastery, config), confidence: confidenceFor(answers) };
  });
  const weak = new Set(items.filter((i) => i.status !== "mastered").map((i) => i.conceptId));
  const passed = items.filter((i) => i.status === "mastered").map((i) => i.conceptId);
  const unassessable = state.unassessable.filter((id) => !(id in state.assessed));
  const targetPassed = state.assessed[state.targetId] !== undefined && !weak.has(state.targetId);

  // Root cause candidates: weak concepts with no weak or unknown prerequisite.
  // A prerequisite that is merely "unassessed" because it was never reached
  // means the weak concept passed its own branch check, so it counts as clear.
  const rootCauses: string[] = [];
  for (const id of weak) {
    const ps = graph.prereqs.get(id) ?? [];
    const blocked = ps.some((p) => weak.has(p) || unassessable.includes(p));
    if (!blocked) rootCauses.push(id);
  }
  rootCauses.sort((a, b) => a.localeCompare(b));

  // Learning path: all weak + unassessable concepts, plus the target if it is weak.
  const pathSet = new Set<string>([...weak, ...unassessable]);
  if (!targetPassed) pathSet.add(state.targetId);
  const learningPath = targetPassed ? [] : topologicalSort(graph, pathSet);

  // Chains from each root cause up to the target through weak nodes only.
  const chains: Record<string, string[]> = {};
  for (const rc of rootCauses) {
    chains[rc] = weakChain(graph, rc, state.targetId, pathSet);
  }

  return {
    targetId: state.targetId,
    threshold: config.masteryThreshold,
    assessed: items,
    passed,
    needsRevision: [...weak],
    unassessable,
    rootCauses,
    learningPath,
    chains,
    targetPassed,
  };
}

/** Shortest dependent-ward path from `from` to `to` using only nodes in `allowed`. */
function weakChain(graph: CurriculumGraph, from: string, to: string, allowed: Set<string>): string[] {
  if (from === to) return [from];
  const prev = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const dep of graph.dependents.get(cur) ?? []) {
      if (!allowed.has(dep) || prev.has(dep)) continue;
      prev.set(dep, cur);
      if (dep === to) {
        const path = [to];
        let p = prev.get(to) ?? null;
        while (p) { path.unshift(p); p = prev.get(p) ?? null; }
        return path;
      }
      queue.push(dep);
    }
  }
  return [from];
}

/** Convenience for tests and offline simulation: answer every question using a callback. */
export function runSimulation(
  graph: CurriculumGraph,
  targetId: string,
  bank: QuestionBank,
  isCorrect: (q: EngineQuestion) => boolean,
  config?: Partial<EngineConfig>,
  recentQuestionIds: string[] = [],
): { state: SessionState; result: DiagnosisResult } {
  let state = createSession(graph, targetId, bank, config, recentQuestionIds);
  let guard = 0;
  while (!state.finished) {
    if (++guard > 10_000) throw new Error("Diagnostic simulation did not terminate");
    const q = currentQuestion(state);
    if (!q) break;
    state = recordAnswer(graph, state, bank, q.id, isCorrect(q));
  }
  return { state, result: buildResult(graph, state) };
}
