/**
 * Curriculum DAG utilities.
 * Edges point from a prerequisite to the concept that depends on it.
 * Pure functions only: no React, no Supabase.
 */

export interface ConceptNode {
  id: string;
  prerequisites: string[];
}

export interface CurriculumGraph {
  /** All known node ids. */
  nodes: Set<string>;
  /** id -> direct prerequisite ids. */
  prereqs: Map<string, string[]>;
  /** id -> ids of concepts that directly depend on it. */
  dependents: Map<string, string[]>;
}

export interface GraphIssues {
  /** Edges that referenced a concept id that does not exist (dropped). */
  missingPrerequisites: { concept: string; missing: string }[];
  /** Self-referencing prerequisites (dropped). */
  selfLoops: string[];
}

export class CycleError extends Error {
  readonly cycle: string[];
  constructor(cycle: string[]) {
    super(`Prerequisite cycle detected: ${cycle.join(" -> ")}`);
    this.name = "CycleError";
    this.cycle = cycle;
  }
}

/**
 * Builds a graph from node definitions.
 * Missing prerequisites and self loops are removed and reported.
 * Throws CycleError when the remaining edges contain a cycle.
 */
export function buildGraph(nodes: ConceptNode[]): { graph: CurriculumGraph; issues: GraphIssues } {
  const ids = new Set(nodes.map((n) => n.id));
  const prereqs = new Map<string, string[]>();
  const dependents = new Map<string, string[]>();
  const issues: GraphIssues = { missingPrerequisites: [], selfLoops: [] };

  for (const id of ids) {
    prereqs.set(id, []);
    dependents.set(id, []);
  }

  for (const node of nodes) {
    const seen = new Set<string>();
    for (const p of node.prerequisites) {
      if (p === node.id) {
        issues.selfLoops.push(node.id);
        continue;
      }
      if (!ids.has(p)) {
        issues.missingPrerequisites.push({ concept: node.id, missing: p });
        continue;
      }
      if (seen.has(p)) continue; // ignore duplicate edges
      seen.add(p);
      prereqs.get(node.id)!.push(p);
      dependents.get(p)!.push(node.id);
    }
  }

  const graph: CurriculumGraph = { nodes: ids, prereqs, dependents };
  const cycle = findCycle(graph);
  if (cycle) throw new CycleError(cycle);
  return { graph, issues };
}

/**
 * Detects a cycle with an iterative three-colour DFS.
 * Returns the cycle as a list of ids (first id repeated at the end) or null.
 */
export function findCycle(graph: CurriculumGraph): string[] | null {
  const WHITE = 0, GREY = 1, BLACK = 2;
  const colour = new Map<string, number>();
  for (const id of graph.nodes) colour.set(id, WHITE);

  for (const start of graph.nodes) {
    if (colour.get(start) !== WHITE) continue;
    const path: string[] = [];
    const stack: { id: string; i: number }[] = [{ id: start, i: 0 }];
    colour.set(start, GREY);
    path.push(start);

    while (stack.length) {
      const frame = stack[stack.length - 1];
      const next = graph.prereqs.get(frame.id)!;
      if (frame.i < next.length) {
        const child = next[frame.i++];
        const c = colour.get(child);
        if (c === GREY) {
          const from = path.indexOf(child);
          return [...path.slice(from), child];
        }
        if (c === WHITE) {
          colour.set(child, GREY);
          path.push(child);
          stack.push({ id: child, i: 0 });
        }
      } else {
        colour.set(frame.id, BLACK);
        path.pop();
        stack.pop();
      }
    }
  }
  return null;
}

/**
 * All transitive prerequisites of a concept (excluding the concept itself),
 * using BFS with visited tracking so shared prerequisites are visited once.
 */
export function ancestorsOf(graph: CurriculumGraph, id: string): Set<string> {
  const visited = new Set<string>();
  const queue = [...(graph.prereqs.get(id) ?? [])];
  while (queue.length) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const p of graph.prereqs.get(cur) ?? []) if (!visited.has(p)) queue.push(p);
  }
  return visited;
}

/** All concepts that transitively depend on `id`. */
export function descendantsOf(graph: CurriculumGraph, id: string): Set<string> {
  const visited = new Set<string>();
  const queue = [...(graph.dependents.get(id) ?? [])];
  while (queue.length) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const d of graph.dependents.get(cur) ?? []) if (!visited.has(d)) queue.push(d);
  }
  return visited;
}

/**
 * Kahn's algorithm over the sub-graph induced by `subset`
 * (all nodes when omitted). Prerequisites come before dependents.
 * Ties are broken by the optional `tieBreak` comparator, then by id,
 * so the order is deterministic.
 * Throws CycleError if the induced sub-graph is cyclic.
 */
export function topologicalSort(
  graph: CurriculumGraph,
  subset?: Iterable<string>,
  tieBreak?: (a: string, b: string) => number,
): string[] {
  const include = new Set(subset ?? graph.nodes);
  for (const id of include) if (!graph.nodes.has(id)) include.delete(id);

  const indegree = new Map<string, number>();
  for (const id of include) {
    indegree.set(id, (graph.prereqs.get(id) ?? []).filter((p) => include.has(p)).length);
  }

  const cmp = (a: string, b: string) => (tieBreak ? tieBreak(a, b) : 0) || a.localeCompare(b);
  const ready = [...include].filter((id) => indegree.get(id) === 0).sort(cmp);
  const order: string[] = [];

  while (ready.length) {
    const id = ready.shift()!;
    order.push(id);
    for (const dep of graph.dependents.get(id) ?? []) {
      if (!include.has(dep)) continue;
      const d = indegree.get(dep)! - 1;
      indegree.set(dep, d);
      if (d === 0) {
        ready.push(dep);
        ready.sort(cmp);
      }
    }
  }

  if (order.length !== include.size) {
    const stuck = [...include].filter((id) => !order.includes(id));
    throw new CycleError([...stuck, stuck[0]]);
  }
  return order;
}

/** Depth of each node: 0 for nodes without prerequisites, else 1 + max(prereq depth). */
export function depths(graph: CurriculumGraph): Map<string, number> {
  const order = topologicalSort(graph);
  const out = new Map<string, number>();
  for (const id of order) {
    const ps = graph.prereqs.get(id) ?? [];
    out.set(id, ps.length ? 1 + Math.max(...ps.map((p) => out.get(p)!)) : 0);
  }
  return out;
}
