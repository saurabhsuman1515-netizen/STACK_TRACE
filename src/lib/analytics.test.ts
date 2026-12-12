import { describe, expect, it } from "vitest";
import { progressionBySession, sessionScore, studyRhythm, weeklyActivity } from "./analytics";
import type { AnswerRow, LearningPath, MasteryHistoryRow } from "./data/types";

const h = (sessionId: string, conceptId: string, mastery: number, status: MasteryHistoryRow["status"], at: string): MasteryHistoryRow => ({ sessionId, conceptId, mastery, status, updatedAt: at });

describe("progressionBySession", () => {
  it("returns an empty list for no history", () => {
    expect(progressionBySession([])).toEqual([]);
  });

  it("tracks gap reduction across sessions using each concept's latest status", () => {
    const pts = progressionBySession([
      h("s1", "pointers", 0.2, "gap", "2026-01-01T10:00:00Z"),
      h("s1", "trees", 0.3, "gap", "2026-01-01T10:05:00Z"),
      h("s2", "pointers", 0.85, "mastered", "2026-01-10T10:00:00Z"),
    ]);
    expect(pts.map((p) => p.gapsAfter)).toEqual([2, 1]);
    expect(pts[1].masteredAfter).toBe(1);
    expect(pts[0].avgMastery).toBeCloseTo(0.25);
  });
});

describe("weeklyActivity", () => {
  const a = (at: string, ok: boolean): AnswerRow => ({ sessionId: "s", conceptId: "c", isCorrect: ok, answeredAt: at });
  it("groups answers by week", () => {
    const rows = weeklyActivity([a("2026-03-02T09:00:00", true), a("2026-03-04T09:00:00", false), a("2026-03-10T09:00:00", true)]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ answers: 2, correct: 1 });
  });
  it("handles no answers", () => expect(weeklyActivity([])).toEqual([]));
});

describe("sessionScore", () => {
  it("is null with no answers and counts correct otherwise", () => {
    expect(sessionScore([], "x")).toBeNull();
    const rows: AnswerRow[] = [
      { sessionId: "x", conceptId: "c", isCorrect: true, answeredAt: "2026-01-01" },
      { sessionId: "x", conceptId: "c", isCorrect: false, answeredAt: "2026-01-01" },
      { sessionId: "y", conceptId: "c", isCorrect: true, answeredAt: "2026-01-01" },
    ];
    expect(sessionScore(rows, "x")).toEqual({ correct: 1, total: 2 });
  });
});

describe("studyRhythm", () => {
  it("counts unique days with answers or completed path items without inventing activity", () => {
    const now = new Date(2026, 3, 10, 12);
    const answers: AnswerRow[] = [
      { sessionId: "s1", conceptId: "c1", isCorrect: true, answeredAt: new Date(2026, 3, 10, 9).toISOString() },
      { sessionId: "s1", conceptId: "c2", isCorrect: false, answeredAt: new Date(2026, 3, 10, 10).toISOString() },
      { sessionId: "s2", conceptId: "c1", isCorrect: true, answeredAt: new Date(2026, 3, 9, 9).toISOString() },
    ];
    const paths: LearningPath[] = [{
      id: "p1", sessionId: null, targetConceptId: "c1", createdAt: "",
      items: [{ id: "i1", conceptId: "c1", position: 0, completed: true, completedAt: new Date(2026, 3, 8, 9).toISOString() }],
    }];
    expect(studyRhythm(answers, paths, now)).toEqual({ activeDaysThisWeek: 3, weeklyGoal: 3, currentStreak: 3 });
    expect(studyRhythm([], [], now)).toEqual({ activeDaysThisWeek: 0, weeklyGoal: 3, currentStreak: 0 });
  });
});
