import type { AnswerRow, MasteryHistoryRow } from "./data/types";
import { weekKey } from "./utils";

export interface ProgressionPoint {
  sessionId: string;
  date: string;
  /** Average mastery of the concepts measured in this session. */
  avgMastery: number;
  /** Number of concepts currently in "gap" after applying this session on top of earlier ones. */
  gapsAfter: number;
  /** Number of concepts currently mastered after this session. */
  masteredAfter: number;
}

/**
 * Walks mastery history in time order, keeping each concept's latest status,
 * and records totals after every session. Uses only stored records.
 */
export function progressionBySession(history: MasteryHistoryRow[]): ProgressionPoint[] {
  const bySession = new Map<string, MasteryHistoryRow[]>();
  for (const h of [...history].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))) {
    bySession.set(h.sessionId, [...(bySession.get(h.sessionId) ?? []), h]);
  }
  const latest = new Map<string, MasteryHistoryRow["status"]>();
  const points: ProgressionPoint[] = [];
  for (const [sessionId, rows] of bySession) {
    for (const r of rows) latest.set(r.conceptId, r.status);
    const statuses = [...latest.values()];
    points.push({
      sessionId,
      date: rows[rows.length - 1].updatedAt,
      avgMastery: rows.reduce((s, r) => s + r.mastery, 0) / rows.length,
      gapsAfter: statuses.filter((s) => s === "gap").length,
      masteredAfter: statuses.filter((s) => s === "mastered").length,
    });
  }
  return points;
}

/** Answers per ISO week (Monday start), oldest first. */
export function weeklyActivity(answers: AnswerRow[]): { week: string; answers: number; correct: number }[] {
  const map = new Map<string, { answers: number; correct: number }>();
  for (const a of answers) {
    const k = weekKey(a.answeredAt);
    const cur = map.get(k) ?? { answers: 0, correct: 0 };
    cur.answers += 1;
    if (a.isCorrect) cur.correct += 1;
    map.set(k, cur);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, v]) => ({ week, ...v }));
}

/** Score for one session: share of correct answers, or null when nothing was answered. */
export function sessionScore(answers: AnswerRow[], sessionId: string): { correct: number; total: number } | null {
  const rows = answers.filter((a) => a.sessionId === sessionId);
  if (!rows.length) return null;
  return { correct: rows.filter((r) => r.isCorrect).length, total: rows.length };
}
