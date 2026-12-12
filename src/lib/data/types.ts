import type { MasteryStatus } from "../diagnostic/engine";

export type { MasteryStatus };

export interface Subject {
  id: string;
  slug: string;
  name: string;
  branch: string;
  description: string;
}

export interface Resource {
  title: string;
  url: string;
  kind: string;
}

export interface Concept {
  id: string;
  subjectId: string;
  slug: string;
  name: string;
  description: string;
  semester: number;
  difficulty: number;
  objectives: string[];
  prerequisites: string[]; // concept ids
  resources: Resource[];
}

export interface Curriculum {
  subjects: Subject[];
  concepts: Concept[];
}

/** A question as shown to students: no answer key. */
export interface PublicQuestion {
  id: string;
  conceptId: string;
  body: string;
  options: string[];
  difficulty: number;
}

export interface AnswerResult {
  isCorrect: boolean;
  correctIndex: number;
  explanation: string;
  duplicate: boolean;
}

export interface Profile {
  id: string;
  fullName: string;
  college: string;
  branch: string;
  semester: number;
  experience: "beginner" | "intermediate" | "advanced";
  goals: string;
  role: "student" | "instructor" | "admin";
  onboarded: boolean;
}

export type ProfilePatch = Partial<Omit<Profile, "id" | "role">>;

export interface MasteryRecord {
  conceptId: string;
  mastery: number;
  status: Exclude<MasteryStatus, "unassessed">;
  updatedAt: string;
}

export interface MasteryHistoryRow extends MasteryRecord {
  sessionId: string;
}

export interface SessionSummary {
  /** Stored snapshot so reports can be re-rendered without re-running the engine. */
  result?: import("../diagnostic/engine").DiagnosisResult;
}

export interface SessionRow {
  id: string;
  subjectId: string;
  targetConceptId: string;
  status: "in_progress" | "completed" | "abandoned";
  threshold: number;
  questionsPerConcept: number;
  rootCauseIds: string[];
  summary: SessionSummary;
  startedAt: string;
  completedAt: string | null;
}

export interface AnswerRow {
  sessionId: string;
  conceptId: string;
  isCorrect: boolean;
  answeredAt: string;
}

export interface PathItem {
  id: string;
  conceptId: string;
  position: number;
  completed: boolean;
  completedAt: string | null;
}

export interface LearningPath {
  id: string;
  sessionId: string | null;
  targetConceptId: string;
  createdAt: string;
  items: PathItem[];
}

export interface ReviewRecord {
  id: string;
  conceptId: string;
  intervalDays: 3 | 7 | 21;
  dueAt: string;
  completedAt: string | null;
}

export interface SharedReportSnapshot {
  result: import("../diagnostic/engine").DiagnosisResult;
  conceptNames: Record<string, string>;
}

export interface InstructorClass {
  id: string;
  name: string;
  code: string;
  createdAt: string;
}

export interface ClassStudentProgress {
  studentId: string;
  studentName: string;
  assessedConcepts: number;
  averageMastery: number;
  weakConcepts: { conceptId: string; conceptName: string; mastery: number; status: "shaky" | "gap" }[];
}

/** Everything the app needs from a backend. Implemented for Supabase and for local demo mode. */
export interface Repository {
  readonly mode: "supabase" | "demo";
  getCurriculum(): Promise<Curriculum>;
  getQuestions(conceptIds: string[]): Promise<PublicQuestion[]>;

  getProfile(userId: string): Promise<Profile | null>;
  saveProfile(userId: string, patch: ProfilePatch): Promise<Profile>;

  getMastery(userId: string): Promise<MasteryRecord[]>;
  getMasteryHistory(userId: string): Promise<MasteryHistoryRow[]>;
  getAnswers(userId: string): Promise<AnswerRow[]>;
  getRecentQuestionIds(userId: string, limit: number, excludeSessionId?: string): Promise<string[]>;
  /** Answers already stored for one session, in order, used to resume a session. */
  getSessionAnswers(sessionId: string): Promise<{ questionId: string; conceptId: string; isCorrect: boolean }[]>;
  reportQuestion(questionId: string): Promise<void>;

  startSession(targetConceptId: string, threshold: number, questionsPerConcept: number): Promise<string>;
  submitAnswer(sessionId: string, questionId: string, selectedIndex: number): Promise<AnswerResult>;
  recordConceptMastery(sessionId: string, conceptId: string): Promise<number>;
  completeSession(sessionId: string, rootCauseIds: string[], summary: SessionSummary): Promise<void>;
  abandonSession(sessionId: string): Promise<void>;
  getSession(sessionId: string): Promise<SessionRow | null>;
  listSessions(): Promise<SessionRow[]>;

  createLearningPath(sessionId: string | null, targetConceptId: string, conceptIds: string[]): Promise<string>;
  getLearningPath(pathId: string): Promise<LearningPath | null>;
  listLearningPaths(): Promise<LearningPath[]>;
  setPathItemCompleted(itemId: string, completed: boolean): Promise<void>;
  getDueReviews(userId: string, dueBefore: string): Promise<ReviewRecord[]>;
  getReviewSchedule(userId: string): Promise<ReviewRecord[]>;
  completeReview(reviewId: string): Promise<void>;
  getReportShareStatus(sessionId: string): Promise<boolean>;
  createSharedReport(sessionId: string): Promise<string>;
  revokeSharedReport(sessionId: string): Promise<void>;
  getSharedReport(token: string): Promise<SharedReportSnapshot | null>;

  createInstructorClass(name: string): Promise<InstructorClass>;
  listInstructorClasses(): Promise<InstructorClass[]>;
  joinClass(code: string): Promise<void>;
  getClassProgress(classId: string): Promise<ClassStudentProgress[]>;
}
