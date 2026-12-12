import { beforeEach, describe, expect, it } from "vitest";
import curriculum from "../../../data/curriculum.json";
import { createDemoRepo } from "./demoRepo";

describe("demo curriculum", () => {
  it("serves all subjects and assigns new sessions to the selected concept's subject", async () => {
    const repo = createDemoRepo();
    const curriculumData = await repo.getCurriculum();
    expect(curriculumData.subjects.map((subject) => subject.id)).toEqual([
      "data-structures", "dbms", "operating-systems",
    ]);
    expect(curriculumData.concepts.find((concept) => concept.id === "db-indexing")?.subjectId).toBe("dbms");
    expect(curriculumData.concepts.find((concept) => concept.id === "cpu-scheduling")?.subjectId).toBe("operating-systems");

    const sessionId = await repo.startSession("cpu-scheduling", 0.7, 3);
    await expect(repo.getSession(sessionId)).resolves.toMatchObject({ subjectId: "operating-systems" });
    await expect(repo.getQuestions(["cpu-scheduling"])).resolves.toHaveLength(8);
  });
});

describe("demo review schedule", () => {
  beforeEach(() => localStorage.clear());

  it("schedules 3, 7, and 21 day reviews once for mastered concepts", async () => {
    const repo = createDemoRepo();
    await repo.saveProfile("student-1", {});
    const sessionId = await repo.startSession("c-basics", 0.7, 1);
    const source = curriculum.questions.find((question) => question.c === "c-basics")!;
    const questionIndex = curriculum.questions.indexOf(source);
    await repo.submitAnswer(sessionId, `c-basics:${questionIndex}`, source.a);
    await repo.recordConceptMastery(sessionId, "c-basics");
    await repo.recordConceptMastery(sessionId, "c-basics");

    const due = await repo.getDueReviews("student-1", new Date(Date.now() + 22 * 24 * 60 * 60 * 1000).toISOString());
    expect(due.map((review) => review.intervalDays)).toEqual([3, 7, 21]);

    await repo.completeReview(due[0].id);
    await expect(repo.getDueReviews("student-1", new Date(Date.now() + 22 * 24 * 60 * 60 * 1000).toISOString())).resolves.toHaveLength(2);
    await expect(repo.getReviewSchedule("student-1")).resolves.toHaveLength(3);
  });

  it("creates an opt-in read-only link that can be revoked", async () => {
    const repo = createDemoRepo();
    await repo.saveProfile("student-1", {});
    const sessionId = await repo.startSession("c-basics", 0.7, 3);
    const result = {
      targetId: "c-basics", threshold: 0.7, assessed: [], passed: [], needsRevision: [],
      unassessable: [], rootCauses: [], learningPath: [], chains: {}, targetPassed: true,
    };
    await repo.completeSession(sessionId, [], { result });
    const token = await repo.createSharedReport(sessionId);

    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(await repo.getReportShareStatus(sessionId)).toBe(true);
    expect((await repo.getSharedReport(token))?.conceptNames["c-basics"]).toBe("C Basics");
    await repo.revokeSharedReport(sessionId);
    expect(await repo.getReportShareStatus(sessionId)).toBe(false);
    expect(await repo.getSharedReport(token)).toBeNull();
  });
});
