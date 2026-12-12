import { describe, expect, it } from "vitest";
import curriculum from "../../data/curriculum.json";
import { buildGraph } from "./graph/dag";

const defaultSubject = curriculum.subjects[0]?.slug;
if (!defaultSubject) throw new Error("Curriculum test data must define at least one subject");
const subjectOf = (concept: (typeof curriculum.concepts)[number]) =>
  "subject" in concept && typeof concept.subject === "string" ? concept.subject : defaultSubject;

describe("starter curriculum data", () => {
  it("has at least eight four-option questions for every concept across difficulties 1 through 5", () => {
    const questionsByConcept = new Map<string, typeof curriculum.questions>();
    for (const question of curriculum.questions) {
      const questions = questionsByConcept.get(question.c) ?? [];
      questions.push(question);
      questionsByConcept.set(question.c, questions);
      expect(question.o).toHaveLength(4);
      expect(question.a).toBeGreaterThanOrEqual(0);
      expect(question.a).toBeLessThan(4);
      expect(question.d).toBeGreaterThanOrEqual(1);
      expect(question.d).toBeLessThanOrEqual(5);
    }

    for (const concept of curriculum.concepts) {
      expect(questionsByConcept.get(concept.slug)?.length, concept.slug).toBeGreaterThanOrEqual(8);
    }
    expect(new Set(curriculum.questions.map((question) => question.d))).toEqual(new Set([1, 2, 3, 4, 5]));
  });

  it("assigns every concept to a subject and keeps the combined prerequisite graph acyclic", () => {
    const subjectSlugs = new Set(curriculum.subjects.map((subject) => subject.slug));
    for (const concept of curriculum.concepts) expect(subjectSlugs.has(subjectOf(concept))).toBe(true);

    const { graph, issues } = buildGraph(curriculum.concepts.map((concept) => ({
      id: concept.slug,
      prerequisites: concept.prerequisites,
    })));
    expect(issues.missingPrerequisites).toEqual([]);
    expect(graph.nodes.size).toBe(curriculum.concepts.length);
  });

  it("includes the intended cross-subject prerequisite links", () => {
    const bySlug = new Map(curriculum.concepts.map((concept) => [concept.slug, concept]));
    expect(bySlug.get("db-indexing")?.prerequisites).toContain("b-trees");
    expect(bySlug.get("cpu-scheduling")?.prerequisites).toContain("queues");
    const scheduling = bySlug.get("cpu-scheduling");
    expect(scheduling?.prerequisites.some((id) => {
      const prerequisite = bySlug.get(id);
      return !!prerequisite && subjectOf(prerequisite) !== subjectOf(scheduling);
    })).toBe(true);
  });
});
