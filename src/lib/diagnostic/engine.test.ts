import { describe, expect, it } from "vitest";
import curriculum from "../../../data/curriculum.json";
import { buildGraph } from "../graph/dag";
import {
  confidenceFor, createSession, currentQuestion, estimateMastery, recordAnswer, runSimulation,
  statusFor, DEFAULT_CONFIG, QuestionBank, EngineQuestion,
} from "./engine";

/** Real curriculum graph and a synthetic bank spanning all five difficulty levels. */
const { graph } = buildGraph(curriculum.concepts.map((c) => ({ id: c.slug, prerequisites: c.prerequisites })));
const bank: QuestionBank = {};
for (const c of curriculum.concepts) {
  bank[c.slug] = [1, 2, 3, 4, 5].map((d) => ({ id: `${c.slug}:${d}`, conceptId: c.slug, difficulty: d }));
}
const knows = (known: string[]) => (q: EngineQuestion) => known.includes(q.conceptId);

describe("estimateMastery / statusFor", () => {
  it("smooths small samples", () => {
    const eq = (c: boolean) => ({ correct: c, difficulty: 1 });
    expect(estimateMastery([eq(true), eq(true), eq(true)])).toBeCloseTo(0.875);
    expect(estimateMastery([eq(true), eq(true), eq(false)])).toBeCloseTo(0.625);
    expect(estimateMastery([eq(false), eq(false), eq(false)])).toBeCloseTo(0.125);
  });
  it("is neutral with no evidence", () => {
    expect(estimateMastery([])).toBe(0.5);
  });
  it("maps to statuses using the threshold", () => {
    expect(statusFor(0.8, DEFAULT_CONFIG)).toBe("mastered");
    expect(statusFor(0.6, DEFAULT_CONFIG)).toBe("shaky");
    expect(statusFor(0.2, DEFAULT_CONFIG)).toBe("gap");
    expect(statusFor(undefined, DEFAULT_CONFIG)).toBe("unassessed");
  });
});

describe("adaptive question selection", () => {
  it("starts at medium difficulty and adjusts upward or downward", () => {
    let s = createSession(graph, "c-basics", bank);
    expect(currentQuestion(s)?.difficulty).toBe(3);
    s = recordAnswer(graph, s, bank, currentQuestion(s)!.id, true);
    expect(currentQuestion(s)?.difficulty).toBe(4);

    s = createSession(graph, "c-basics", bank);
    s = recordAnswer(graph, s, bank, currentQuestion(s)!.id, false);
    expect(currentQuestion(s)?.difficulty).toBe(2);
  });

  it("avoids recent questions and stops after two consistent results", () => {
    let s = createSession(graph, "c-basics", bank, undefined, ["c-basics:3"]);
    expect(currentQuestion(s)?.difficulty).toBe(2);
    s = recordAnswer(graph, s, bank, currentQuestion(s)!.id, true);
    s = recordAnswer(graph, s, bank, currentQuestion(s)!.id, true);
    expect(s.answers).toHaveLength(2);
    expect(s.assessed["c-basics"]).toBeDefined();
    expect(s.finished).toBe(true);
  });

  it("respects the configured maximum when answers do not converge", () => {
    let s = createSession(graph, "c-basics", bank, { questionsPerConcept: 3 });
    const outcomes = [true, false, true];
    for (const outcome of outcomes) s = recordAnswer(graph, s, bank, currentQuestion(s)!.id, outcome);
    expect(s.answers).toHaveLength(3);
    expect(s.assessed["c-basics"]).toBeDefined();
    expect(s.finished).toBe(true);
  });

  it("can run a fixed three-question retest without tracing prerequisites", () => {
    let s = createSession(graph, "avl-trees", bank, { questionsPerConcept: 3, adaptiveStopping: false, tracePrerequisites: false });
    for (let i = 0; i < 3; i++) s = recordAnswer(graph, s, bank, currentQuestion(s)!.id, false);
    expect(s.answers).toHaveLength(3);
    expect(s.finished).toBe(true);
    expect(Object.keys(s.assessed)).toEqual(["avl-trees"]);
  });
});

describe("backward traversal", () => {
  it("stops immediately when the target is mastered", () => {
    const { state, result } = runSimulation(graph, "avl-trees", bank, () => true);
    expect(Object.keys(state.assessed)).toEqual(["avl-trees"]);
    expect(result.targetPassed).toBe(true);
    expect(result.rootCauses).toEqual([]);
    expect(result.learningPath).toEqual([]);
  });

  it("finds pointers as the root cause for the documented AVL scenario", () => {
    const known = ["c-basics", "variables-types", "functions", "recursion"];
    const { result } = runSimulation(graph, "avl-trees", bank, knows(known));
    expect(result.rootCauses).toEqual(["pointers"]);
    expect(result.learningPath).toEqual(["pointers", "linked-lists", "trees", "binary-trees", "bst", "avl-trees"]);
    expect(result.chains["pointers"]).toEqual(["pointers", "linked-lists", "trees", "binary-trees", "bst", "avl-trees"]);
    // Branches that pass are not expanded further.
    expect(result.passed).toContain("recursion");
  });

  it("does not assess prerequisites of a mastered branch", () => {
    const known = ["trees", "linked-lists", "recursion"];
    const { state } = runSimulation(graph, "avl-trees", bank, knows(known));
    expect(state.assessed["pointers"]).toBeUndefined();
    expect(state.assessed["c-basics"]).toBeUndefined();
  });

  it("assesses a shared prerequisite only once", () => {
    // graphs depends on linked-lists, queues, stacks; queues and stacks share arrays.
    const { state } = runSimulation(graph, "graphs", bank, () => false);
    const arrayAnswers = state.answers.filter((a) => a.conceptId === "arrays");
    expect(arrayAnswers).toHaveLength(2);
  });

  it("reports multiple independent root causes", () => {
    const known = ["c-basics", "variables-types", "functions", "pointers", "linked-lists"];
    const { result } = runSimulation(graph, "graphs", bank, knows(known));
    expect(result.rootCauses.sort()).toEqual(["arrays"]);
    // heaps-style case with two weak roots:
    const r2 = runSimulation(graph, "trees", bank, knows(["c-basics", "variables-types"])).result;
    expect(r2.rootCauses.sort()).toEqual(["functions", "pointers"].sort());
  });

  it("classifies confidence using answer count and consistency", () => {
    expect(confidenceFor([{ correct: true }])).toBe("low");
    expect(confidenceFor([{ correct: true }, { correct: false }, { correct: true }])).toBe("medium");
    expect(confidenceFor([{ correct: false }, { correct: false }])).toBe("high");
  });

  it("keeps a mixed three-answer concept assessable", () => {
    const { result } = runSimulation(graph, "pointers", bank, (q) => q.difficulty === 2 || q.difficulty === 4);
    const item = result.assessed.find((i) => i.conceptId === "pointers")!;
    expect(item.status).toBe("shaky");
  });
});

describe("edge cases", () => {
  it("throws for an unknown target", () => {
    expect(() => createSession(graph, "nope", bank)).toThrow();
  });

  it("ignores duplicate answer submissions", () => {
    let s = createSession(graph, "c-basics", bank);
    const q = currentQuestion(s)!;
    s = recordAnswer(graph, s, bank, q.id, true);
    const again = recordAnswer(graph, s, bank, q.id, false);
    expect(again.answers).toHaveLength(1);
    expect(again.answers[0].correct).toBe(true);
  });

  it("ignores answers to questions outside the current concept", () => {
    const s = createSession(graph, "pointers", bank);
    expect(recordAnswer(graph, s, bank, "arrays:1", true).answers).toHaveLength(0);
  });

  it("finishes with nothing assessed when the question bank is empty", () => {
    const s = createSession(graph, "avl-trees", {});
    expect(s.finished).toBe(true);
    expect(Object.keys(s.assessed)).toHaveLength(0);
  });

  it("keeps investigating prerequisites of a concept without questions", () => {
    const partial: QuestionBank = { ...bank, trees: [] };
    const { result } = runSimulation(graph, "trees", partial, knows(["c-basics", "variables-types", "functions", "pointers", "linked-lists"]));
    expect(result.unassessable).toContain("trees");
    // target is not marked passed, and is still on the learning path
    expect(result.learningPath).toContain("trees");
  });

  it("builds a partial result from an incomplete session", () => {
    let s = createSession(graph, "avl-trees", bank);
    for (const outcome of [false, true, false]) s = recordAnswer(graph, s, bank, currentQuestion(s)!.id, outcome);
    expect(s.finished).toBe(false);
    expect(Object.keys(s.assessed)).toEqual(["avl-trees"]);
  });

  it("clamps out-of-range configuration", () => {
    const s = createSession(graph, "c-basics", bank, { questionsPerConcept: 99, masteryThreshold: 5 });
    expect(s.config.questionsPerConcept).toBe(5);
    expect(s.config.masteryThreshold).toBeLessThan(1);
  });

  it("always terminates, even if every answer is wrong everywhere", () => {
    const { state } = runSimulation(graph, "b-trees", bank, () => false);
    expect(state.finished).toBe(true);
  });
});
