import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AnswerResult, AnswerRow, ClassStudentProgress, Concept, Curriculum, InstructorClass, LearningPath, MasteryHistoryRow, MasteryRecord, Profile,
  ProfilePatch, PublicQuestion, Repository, ReviewRecord, SessionRow, SessionSummary, SharedReportSnapshot, Subject,
} from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

const mapProfile = (r: any): Profile => ({
  id: r.id,
  fullName: r.full_name,
  college: r.college,
  branch: r.branch,
  semester: r.semester,
  experience: r.experience,
  goals: r.goals,
  role: r.role,
  onboarded: r.onboarded,
});

const mapSession = (r: any): SessionRow => ({
  id: r.id,
  subjectId: r.subject_id,
  targetConceptId: r.target_concept_id,
  status: r.status,
  threshold: Number(r.threshold),
  questionsPerConcept: r.questions_per_concept,
  rootCauseIds: r.root_cause_ids ?? [],
  summary: (r.summary ?? {}) as SessionSummary,
  startedAt: r.started_at,
  completedAt: r.completed_at,
});

const mapPath = (r: any): LearningPath => ({
  id: r.id,
  sessionId: r.session_id,
  targetConceptId: r.target_concept_id,
  createdAt: r.created_at,
  items: [...(r.learning_path_items ?? [])]
    .sort((a: any, b: any) => a.position - b.position)
    .map((i: any) => ({ id: i.id, conceptId: i.concept_id, position: i.position, completed: i.completed, completedAt: i.completed_at })),
});

export function createSupabaseRepo(sb: SupabaseClient): Repository {
  return {
    mode: "supabase",

    async getCurriculum(): Promise<Curriculum> {
      const [subjects, concepts, edges, resources] = await Promise.all([
        sb.from("subjects").select("*").order("name"),
        sb.from("concepts").select("*").order("semester").order("name"),
        sb.from("concept_prerequisites").select("concept_id, prerequisite_id"),
        sb.from("learning_resources").select("concept_id, title, url, kind"),
      ]);
      const prereqs = new Map<string, string[]>();
      for (const e of unwrap<any[]>(edges)) {
        prereqs.set(e.concept_id, [...(prereqs.get(e.concept_id) ?? []), e.prerequisite_id]);
      }
      const res = new Map<string, any[]>();
      for (const r of unwrap<any[]>(resources)) res.set(r.concept_id, [...(res.get(r.concept_id) ?? []), r]);
      return {
        subjects: unwrap<any[]>(subjects).map((s): Subject => ({ id: s.id, slug: s.slug, name: s.name, branch: s.branch, description: s.description })),
        concepts: unwrap<any[]>(concepts).map((c): Concept => ({
          id: c.id, subjectId: c.subject_id, slug: c.slug, name: c.name, description: c.description,
          semester: c.semester, difficulty: c.difficulty, objectives: c.objectives ?? [],
          prerequisites: prereqs.get(c.id) ?? [],
          resources: (res.get(c.id) ?? []).map((r) => ({ title: r.title, url: r.url, kind: r.kind })),
        })),
      };
    },

    async getQuestions(conceptIds): Promise<PublicQuestion[]> {
      if (!conceptIds.length) return [];
      const rows = unwrap<any[]>(await sb.from("questions_public").select("*").in("concept_id", conceptIds));
      return rows.map((q) => ({ id: q.id, conceptId: q.concept_id, body: q.body, options: q.options as string[], difficulty: q.difficulty }));
    },

    async getProfile(userId) {
      const row = unwrap<any | null>(await sb.from("profiles").select("*").eq("id", userId).maybeSingle());
      return row ? mapProfile(row) : null;
    },

    async saveProfile(userId, patch: ProfilePatch) {
      const update: Record<string, unknown> = {};
      if (patch.fullName !== undefined) update.full_name = patch.fullName;
      if (patch.college !== undefined) update.college = patch.college;
      if (patch.branch !== undefined) update.branch = patch.branch;
      if (patch.semester !== undefined) update.semester = patch.semester;
      if (patch.experience !== undefined) update.experience = patch.experience;
      if (patch.goals !== undefined) update.goals = patch.goals;
      if (patch.onboarded !== undefined) update.onboarded = patch.onboarded;
      let row = unwrap<any | null>(await sb.from("profiles").update(update).eq("id", userId).select("*").maybeSingle());
      if (!row) {
        // The sign-up trigger normally creates the row; this is a safety net.
        row = unwrap<any>(await sb.from("profiles").insert({ id: userId, ...update }).select("*").single());
      }
      return mapProfile(row);
    },

    async getMastery(userId): Promise<MasteryRecord[]> {
      const rows = unwrap<any[]>(await sb.from("mastery_records").select("*").eq("user_id", userId));
      return rows.map((r) => ({ conceptId: r.concept_id, mastery: Number(r.mastery), status: r.status, updatedAt: r.updated_at }));
    },

    async getMasteryHistory(userId): Promise<MasteryHistoryRow[]> {
      const rows = unwrap<any[]>(await sb.from("mastery_history").select("*").eq("user_id", userId).order("recorded_at"));
      return rows.map((r) => ({ conceptId: r.concept_id, sessionId: r.session_id, mastery: Number(r.mastery), status: r.status, updatedAt: r.recorded_at }));
    },

    async getAnswers(userId): Promise<AnswerRow[]> {
      const rows = unwrap<any[]>(await sb.from("diagnostic_answers").select("session_id, concept_id, is_correct, answered_at").eq("user_id", userId).order("answered_at"));
      return rows.map((r) => ({ sessionId: r.session_id, conceptId: r.concept_id, isCorrect: r.is_correct, answeredAt: r.answered_at }));
    },

    async getRecentQuestionIds(userId, limit, excludeSessionId) {
      const request = sb.from("diagnostic_answers").select("question_id").eq("user_id", userId);
      const rows = unwrap<any[]>(await (excludeSessionId
        ? request.neq("session_id", excludeSessionId).order("answered_at", { ascending: false }).limit(limit)
        : request.order("answered_at", { ascending: false }).limit(limit)));
      return rows.map((row) => row.question_id);
    },

    async getSessionAnswers(sessionId) {
      const rows = unwrap<any[]>(await sb.from("diagnostic_answers").select("question_id, concept_id, is_correct").eq("session_id", sessionId).order("answered_at"));
      return rows.map((r) => ({ questionId: r.question_id, conceptId: r.concept_id, isCorrect: r.is_correct }));
    },

    async reportQuestion(questionId) {
      const { data, error } = await sb.auth.getUser();
      if (error) throw new Error(error.message);
      if (!data.user) throw new Error("Your session has expired. Please sign in again.");
      unwrap(await sb.from("question_reports").upsert(
        { user_id: data.user.id, question_id: questionId },
        { onConflict: "user_id,question_id", ignoreDuplicates: true },
      ));
    },

    async startSession(target, threshold, qpc) {
      return unwrap<string>(await sb.rpc("start_session", { p_target: target, p_threshold: threshold, p_qpc: qpc }));
    },

    async submitAnswer(sessionId, questionId, selectedIndex): Promise<AnswerResult> {
      const rows = unwrap<any[]>(await sb.rpc("submit_answer", { p_session: sessionId, p_question: questionId, p_selected: selectedIndex }));
      const r = rows[0];
      return { isCorrect: r.is_correct, correctIndex: r.correct_index, explanation: r.explanation, duplicate: r.duplicate };
    },

    async recordConceptMastery(sessionId, conceptId) {
      return Number(unwrap<number>(await sb.rpc("record_concept_mastery", { p_session: sessionId, p_concept: conceptId })));
    },

    async completeSession(sessionId, rootCauseIds, summary) {
      unwrap(await sb.rpc("complete_session", { p_session: sessionId, p_root_causes: rootCauseIds, p_summary: summary }));
    },

    async abandonSession(sessionId) {
      unwrap(await sb.rpc("abandon_session", { p_session: sessionId }));
    },

    async getSession(sessionId) {
      const row = unwrap<any | null>(await sb.from("diagnostic_sessions").select("*").eq("id", sessionId).maybeSingle());
      return row ? mapSession(row) : null;
    },

    async listSessions() {
      return unwrap<any[]>(await sb.from("diagnostic_sessions").select("*").order("started_at", { ascending: false })).map(mapSession);
    },

    async createLearningPath(sessionId, targetConceptId, conceptIds) {
      const { data: userData } = await sb.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Your session has expired. Please sign in again.");
      const path = unwrap<any>(
        await sb.from("learning_paths").insert({ user_id: userId, session_id: sessionId, target_concept_id: targetConceptId }).select("id").single(),
      );
      if (conceptIds.length) {
        unwrap(await sb.from("learning_path_items").insert(conceptIds.map((concept_id, position) => ({ path_id: path.id, concept_id, position }))));
      }
      return path.id as string;
    },

    async getLearningPath(pathId) {
      const row = unwrap<any | null>(await sb.from("learning_paths").select("*, learning_path_items(*)").eq("id", pathId).maybeSingle());
      return row ? mapPath(row) : null;
    },

    async listLearningPaths() {
      return unwrap<any[]>(await sb.from("learning_paths").select("*, learning_path_items(*)").order("created_at", { ascending: false })).map(mapPath);
    },

    async setPathItemCompleted(itemId, completed) {
      unwrap(await sb.from("learning_path_items").update({ completed, completed_at: completed ? new Date().toISOString() : null }).eq("id", itemId));
    },

    async getDueReviews(userId, dueBefore): Promise<ReviewRecord[]> {
      const rows = unwrap<any[]>(await sb.from("review_schedule")
        .select("id, concept_id, interval_days, due_at, completed_at")
        .eq("user_id", userId)
        .is("completed_at", null)
        .lte("due_at", dueBefore)
        .order("due_at"));
      return rows.map((row) => ({
        id: row.id,
        conceptId: row.concept_id,
        intervalDays: row.interval_days,
        dueAt: row.due_at,
        completedAt: row.completed_at,
      }));
    },

    async getReviewSchedule(userId): Promise<ReviewRecord[]> {
      const rows = unwrap<any[]>(await sb.from("review_schedule")
        .select("id, concept_id, interval_days, due_at, completed_at")
        .eq("user_id", userId)
        .order("due_at"));
      return rows.map((row) => ({
        id: row.id,
        conceptId: row.concept_id,
        intervalDays: row.interval_days,
        dueAt: row.due_at,
        completedAt: row.completed_at,
      }));
    },

    async completeReview(reviewId) {
      unwrap(await sb.from("review_schedule").update({ completed_at: new Date().toISOString() }).eq("id", reviewId));
    },

    async getReportShareStatus(sessionId) {
      return unwrap<boolean>(await sb.rpc("get_report_share_status", { p_session: sessionId }));
    },

    async createSharedReport(sessionId) {
      return unwrap<string>(await sb.rpc("create_shared_report", { p_session: sessionId }));
    },

    async revokeSharedReport(sessionId) {
      unwrap(await sb.rpc("revoke_shared_report", { p_session: sessionId }));
    },

    async getSharedReport(token) {
      return unwrap<SharedReportSnapshot | null>(await sb.rpc("get_shared_report", { p_token: token }));
    },

    async createInstructorClass(name) {
      const rows = unwrap<any[]>(await sb.rpc("create_instructor_class", { p_name: name }));
      const row = rows[0];
      if (!row) throw new Error("The class could not be created.");
      return { id: row.class_id, name: row.class_name, code: row.class_code, createdAt: row.created_at };
    },

    async listInstructorClasses() {
      const rows = unwrap<any[]>(await sb.from("instructor_classes").select("id, name, class_code, created_at").order("created_at", { ascending: false }));
      return rows.map((row): InstructorClass => ({ id: row.id, name: row.name, code: row.class_code, createdAt: row.created_at }));
    },

    async joinClass(code) {
      unwrap(await sb.rpc("join_class_with_code", { p_code: code.trim().toUpperCase() }));
    },

    async getClassProgress(classId) {
      const rows = unwrap<any[]>(await sb.rpc("get_instructor_class_progress", { p_class_id: classId }));
      return rows.map((row): ClassStudentProgress => ({
        studentId: row.student_id,
        studentName: row.student_name,
        assessedConcepts: row.assessed_concepts,
        averageMastery: Number(row.average_mastery),
        weakConcepts: row.weak_concepts ?? [],
      }));
    },
  };
}
