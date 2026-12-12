/**
 * Local demo repository: used only when Supabase is not configured.
 * Everything lives in this browser's localStorage and is graded in the browser,
 * so it is NOT secure and NOT shared between devices. It exists so the app can be
 * explored (and developed) before a Supabase project exists.
 */
import curriculumJson from "../../../data/curriculum.json";
import { DEFAULT_CONFIG, estimateMastery, statusFor } from "../diagnostic/engine";
import type {
  AnswerResult, AnswerRow, Concept, Curriculum, LearningPath, MasteryHistoryRow, MasteryRecord, Profile,
  ProfilePatch, PublicQuestion, Repository, SessionRow, SessionSummary, SharedReportSnapshot,
  ReviewRecord,
} from "./types";

const KEY = "stacktrace-demo-v1";
const subjects = curriculumJson.subjects;
const defaultSubjectId = subjects[0]?.slug;
if (!defaultSubjectId) throw new Error("Demo curriculum must define at least one subject");
const subjectForConcept = (concept: (typeof curriculumJson.concepts)[number]) =>
  "subject" in concept && typeof concept.subject === "string" ? concept.subject : defaultSubjectId;

interface StoredAnswer extends AnswerRow { questionId: string; selected: number; difficulty: number }
interface DemoDB {
  profile: Profile | null;
  sessions: SessionRow[];
  answers: StoredAnswer[];
  mastery: Record<string, MasteryRecord>;
  history: MasteryHistoryRow[];
  paths: LearningPath[];
  reviewSchedule: (ReviewRecord & { userId: string; sessionId: string })[];
  sharedReports: { sessionId: string; token: string; report: SharedReportSnapshot; revokedAt: string | null }[];
  questionReports: { questionId: string; reportedAt: string }[];
}

const empty = (): DemoDB => ({ profile: null, sessions: [], answers: [], mastery: {}, history: [], paths: [], reviewSchedule: [], sharedReports: [], questionReports: [] });

function load(): DemoDB {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    return empty();
  }
}
const save = (db: DemoDB) => {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage full or blocked */ }
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const shareToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const concepts: Concept[] = curriculumJson.concepts.map((c) => ({
  id: c.slug, subjectId: subjectForConcept(c), slug: c.slug, name: c.name, description: c.description,
  semester: c.semester, difficulty: c.difficulty, objectives: c.objectives, prerequisites: c.prerequisites,
  resources: c.resource ? [{ title: c.resource.title, url: c.resource.url, kind: "reference" }] : [],
}));

const questions = curriculumJson.questions.map((q, i) => ({ id: `${q.c}:${i}`, ...q }));

export function createDemoRepo(): Repository {
  return {
    mode: "demo",

    async getCurriculum(): Promise<Curriculum> {
      return {
        subjects: subjects.map((s) => ({ id: s.slug, slug: s.slug, name: s.name, branch: s.branch, description: s.description })),
        concepts,
      };
    },

    async getQuestions(conceptIds): Promise<PublicQuestion[]> {
      return questions.filter((q) => conceptIds.includes(q.c)).map((q) => ({ id: q.id, conceptId: q.c, body: q.q, options: q.o, difficulty: q.d }));
    },

    async getProfile(userId) {
      const p = load().profile;
      return p && p.id === userId ? p : null;
    },

    async saveProfile(userId, patch: ProfilePatch) {
      const db = load();
      const base: Profile = db.profile ?? {
        id: userId, fullName: "", college: "", branch: "CSE", semester: 1, experience: "beginner", goals: "", role: "student", onboarded: false,
      };
      db.profile = { ...base, ...patch, id: userId, role: "student" };
      save(db);
      return db.profile;
    },

    async getMastery() { return Object.values(load().mastery); },
    async getMasteryHistory() { return load().history; },
    async getAnswers() { return load().answers.map(({ sessionId, conceptId, isCorrect, answeredAt }) => ({ sessionId, conceptId, isCorrect, answeredAt })); },

    async getRecentQuestionIds(_userId, limit, excludeSessionId) {
      return load().answers
        .filter((answer) => answer.sessionId !== excludeSessionId)
        .sort((a, b) => b.answeredAt.localeCompare(a.answeredAt))
        .slice(0, limit)
        .map((answer) => answer.questionId);
    },

    async getSessionAnswers(sessionId) {
      return load().answers.filter((a) => a.sessionId === sessionId).map((a) => ({ questionId: a.questionId, conceptId: a.conceptId, isCorrect: a.isCorrect }));
    },

    async reportQuestion(questionId) {
      const db = load();
      if (!db.questionReports.some((report) => report.questionId === questionId)) {
        db.questionReports.push({ questionId, reportedAt: new Date().toISOString() });
        save(db);
      }
    },

    async startSession(target, threshold, qpc) {
      if (!concepts.some((c) => c.id === target)) throw new Error("Unknown concept");
      const db = load();
      const id = uid();
      db.sessions.unshift({
        id, subjectId: concepts.find((concept) => concept.id === target)!.subjectId, targetConceptId: target, status: "in_progress",
        threshold: Math.max(0.05, Math.min(0.99, threshold)), questionsPerConcept: Math.max(1, Math.min(5, qpc)),
        rootCauseIds: [], summary: {}, startedAt: new Date().toISOString(), completedAt: null,
      });
      save(db);
      return id;
    },

    async submitAnswer(sessionId, questionId, selected): Promise<AnswerResult> {
      const db = load();
      const s = db.sessions.find((x) => x.id === sessionId);
      if (!s) throw new Error("Session not found");
      if (s.status !== "in_progress") throw new Error("Session is not active");
      const q = questions.find((x) => x.id === questionId);
      if (!q) throw new Error("Question not found");
      if (!Number.isInteger(selected) || selected < 0 || selected > 3) throw new Error("Invalid option");
      const prior = db.answers.find((a) => a.sessionId === sessionId && a.questionId === questionId);
      if (prior) return { isCorrect: prior.isCorrect, correctIndex: q.a, explanation: q.e, duplicate: true };
      const isCorrect = selected === q.a;
      db.answers.push({ sessionId, questionId, conceptId: q.c, isCorrect, answeredAt: new Date().toISOString(), selected, difficulty: q.d });
      save(db);
      return { isCorrect, correctIndex: q.a, explanation: q.e, duplicate: false };
    },

    async recordConceptMastery(sessionId, conceptId) {
      const db = load();
      const s = db.sessions.find((x) => x.id === sessionId);
      if (!s) throw new Error("Session not found");
      const rows = db.answers.filter((a) => a.sessionId === sessionId && a.conceptId === conceptId);
      if (!rows.length) throw new Error("No answers for this concept");
      const mastery = Math.round(estimateMastery(rows.map((r) => ({ correct: r.isCorrect, difficulty: r.difficulty }))) * 1000) / 1000;
      const status = statusFor(mastery, { ...DEFAULT_CONFIG, masteryThreshold: s.threshold, shakyThreshold: Math.min(0.5, s.threshold) }) as MasteryRecord["status"];
      const now = new Date().toISOString();
      db.mastery[conceptId] = { conceptId, mastery, status, updatedAt: now };
      db.history = db.history.filter((h) => !(h.sessionId === sessionId && h.conceptId === conceptId));
      db.history.push({ conceptId, sessionId, mastery, status, updatedAt: now });
      if (status === "mastered") {
        for (const intervalDays of [3, 7, 21] as const) {
          if (db.reviewSchedule.some((review) => review.sessionId === sessionId && review.conceptId === conceptId && review.intervalDays === intervalDays)) continue;
          const dueAt = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000).toISOString();
          db.reviewSchedule.push({ id: uid(), userId: db.profile?.id ?? "", sessionId, conceptId, intervalDays, dueAt, completedAt: null });
        }
      }
      save(db);
      return mastery;
    },

    async completeSession(sessionId, rootCauseIds, summary: SessionSummary) {
      const db = load();
      const s = db.sessions.find((x) => x.id === sessionId);
      if (!s || s.status !== "in_progress") return;
      for (const rc of rootCauseIds) {
        const h = db.history.find((x) => x.sessionId === sessionId && x.conceptId === rc);
        if (!h || h.mastery >= s.threshold) throw new Error("Root cause not supported by session evidence");
      }
      Object.assign(s, { status: "completed", completedAt: new Date().toISOString(), rootCauseIds, summary });
      save(db);
    },

    async abandonSession(sessionId) {
      const db = load();
      const s = db.sessions.find((x) => x.id === sessionId);
      if (s && s.status === "in_progress") Object.assign(s, { status: "abandoned", completedAt: new Date().toISOString() });
      save(db);
    },

    async getSession(id) { return load().sessions.find((s) => s.id === id) ?? null; },
    async listSessions() { return load().sessions; },

    async createLearningPath(sessionId, targetConceptId, conceptIds) {
      const db = load();
      const id = uid();
      db.paths.unshift({
        id, sessionId, targetConceptId, createdAt: new Date().toISOString(),
        items: conceptIds.map((conceptId, position) => ({ id: uid(), conceptId, position, completed: false, completedAt: null })),
      });
      save(db);
      return id;
    },

    async getLearningPath(id) { return load().paths.find((p) => p.id === id) ?? null; },
    async listLearningPaths() { return load().paths; },

    async setPathItemCompleted(itemId, completed) {
      const db = load();
      for (const p of db.paths) {
        const item = p.items.find((i) => i.id === itemId);
        if (item) { item.completed = completed; item.completedAt = completed ? new Date().toISOString() : null; }
      }
      save(db);
    },

    async getDueReviews(userId, dueBefore) {
      return load().reviewSchedule
        .filter((review) => review.userId === userId && !review.completedAt && review.dueAt <= dueBefore)
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
        .map(({ id, conceptId, intervalDays, dueAt, completedAt }) => ({ id, conceptId, intervalDays, dueAt, completedAt }));
    },

    async getReviewSchedule(userId) {
      return load().reviewSchedule
        .filter((review) => review.userId === userId)
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
        .map(({ id, conceptId, intervalDays, dueAt, completedAt }) => ({ id, conceptId, intervalDays, dueAt, completedAt }));
    },

    async completeReview(reviewId) {
      const db = load();
      const review = db.reviewSchedule.find((item) => item.id === reviewId);
      if (!review || review.userId !== db.profile?.id) throw new Error("Review not found");
      review.completedAt = new Date().toISOString();
      save(db);
    },

    async getReportShareStatus(sessionId) {
      return load().sharedReports.some((share) => share.sessionId === sessionId && !share.revokedAt);
    },

    async createSharedReport(sessionId) {
      const db = load();
      if (!db.profile) throw new Error("A signed-in profile is required to share a report");
      const session = db.sessions.find((item) => item.id === sessionId && item.status === "completed");
      const result = session?.summary.result;
      if (!session || !result) throw new Error("Completed report not found");
      const referenced = new Set([
        result.targetId,
        ...result.assessed.map((item) => item.conceptId),
        ...result.passed,
        ...result.needsRevision,
        ...result.rootCauses,
        ...result.unassessable,
        ...result.learningPath,
        ...Object.values(result.chains).flat(),
      ]);
      const token = shareToken();
      const report = {
        result,
        conceptNames: Object.fromEntries(concepts.filter((concept) => referenced.has(concept.id)).map((concept) => [concept.id, concept.name])),
      };
      const existing = db.sharedReports.find((share) => share.sessionId === sessionId);
      if (existing) Object.assign(existing, { token, report, revokedAt: null });
      else db.sharedReports.push({ sessionId, token, report, revokedAt: null });
      save(db);
      return token;
    },

    async revokeSharedReport(sessionId) {
      const db = load();
      const share = db.sharedReports.find((item) => item.sessionId === sessionId && !item.revokedAt);
      if (share) share.revokedAt = new Date().toISOString();
      save(db);
    },

    async getSharedReport(token) {
      const share = load().sharedReports.find((item) => item.token === token && !item.revokedAt);
      return share?.report ?? null;
    },

    async createInstructorClass() { throw new Error("Classrooms require a configured Supabase project."); },
    async listInstructorClasses() { throw new Error("Classrooms require a configured Supabase project."); },
    async joinClass() { throw new Error("Classrooms require a configured Supabase project."); },
    async getClassProgress() { throw new Error("Classrooms require a configured Supabase project."); },
  };
}
