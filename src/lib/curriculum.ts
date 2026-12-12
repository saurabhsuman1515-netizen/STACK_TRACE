import { buildGraph, type CurriculumGraph, type GraphIssues } from "./graph/dag";
import type { Concept, Curriculum, MasteryRecord, MasteryStatus } from "./data/types";

export interface CurriculumIndex {
  curriculum: Curriculum;
  byId: Map<string, Concept>;
  graph: CurriculumGraph;
  issues: GraphIssues;
}

/** Builds the DAG from stored concepts. Throws CycleError if the curriculum data is cyclic. */
export function indexCurriculum(curriculum: Curriculum): CurriculumIndex {
  const { graph, issues } = buildGraph(curriculum.concepts.map((c) => ({ id: c.id, prerequisites: c.prerequisites })));
  return { curriculum, byId: new Map(curriculum.concepts.map((c) => [c.id, c])), graph, issues };
}

export function statusMap(records: MasteryRecord[]): Map<string, MasteryStatus> {
  return new Map(records.map((r) => [r.conceptId, r.status]));
}

export const conceptName = (idx: CurriculumIndex | undefined, id: string) => idx?.byId.get(id)?.name ?? "Unknown concept";

/** Sample mastery for the optional "preview with sample data" toggle. Clearly labelled in the UI; never stored. */
export function sampleMastery(idx: CurriculumIndex): MasteryRecord[] {
  const sample: Record<string, [number, MasteryRecord["status"]]> = {
    "c-basics": [0.88, "mastered"], "variables-types": [0.84, "mastered"], functions: [0.8, "mastered"],
    arrays: [0.76, "mastered"], pointers: [0.2, "gap"], recursion: [0.62, "shaky"],
    "linked-lists": [0.3, "gap"], trees: [0.25, "gap"],
  };
  const now = new Date().toISOString();
  return idx.curriculum.concepts.filter((c) => sample[c.slug]).map((c) => ({ conceptId: c.id, mastery: sample[c.slug][0], status: sample[c.slug][1], updatedAt: now }));
}
