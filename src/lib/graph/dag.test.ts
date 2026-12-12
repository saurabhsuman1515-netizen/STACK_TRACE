import { describe, expect, it } from "vitest";
import { ancestorsOf, buildGraph, CycleError, depths, descendantsOf, findCycle, topologicalSort } from "./dag";

const n = (id: string, prerequisites: string[] = []) => ({ id, prerequisites });

describe("buildGraph", () => {
  it("builds prerequisite and dependent maps", () => {
    const { graph } = buildGraph([n("a"), n("b", ["a"]), n("c", ["a", "b"])]);
    expect(graph.prereqs.get("c")).toEqual(["a", "b"]);
    expect(graph.dependents.get("a")).toEqual(["b", "c"]);
  });

  it("drops and reports missing prerequisites", () => {
    const { graph, issues } = buildGraph([n("a"), n("b", ["a", "ghost"])]);
    expect(graph.prereqs.get("b")).toEqual(["a"]);
    expect(issues.missingPrerequisites).toEqual([{ concept: "b", missing: "ghost" }]);
  });

  it("drops self loops and duplicate edges", () => {
    const { graph, issues } = buildGraph([n("a", ["a"]), n("b", ["a", "a"])]);
    expect(issues.selfLoops).toEqual(["a"]);
    expect(graph.prereqs.get("b")).toEqual(["a"]);
  });

  it("throws CycleError with the cycle path", () => {
    try {
      buildGraph([n("a", ["c"]), n("b", ["a"]), n("c", ["b"])]);
      throw new Error("expected CycleError");
    } catch (e) {
      expect(e).toBeInstanceOf(CycleError);
      const cycle = (e as CycleError).cycle;
      expect(cycle[0]).toBe(cycle[cycle.length - 1]);
      expect(new Set(cycle)).toEqual(new Set(["a", "b", "c"]));
    }
  });
});

describe("findCycle", () => {
  it("returns null for a DAG with shared prerequisites (diamond)", () => {
    const { graph } = buildGraph([n("a"), n("b", ["a"]), n("c", ["a"]), n("d", ["b", "c"])]);
    expect(findCycle(graph)).toBeNull();
  });
});

describe("ancestors and descendants", () => {
  const { graph } = buildGraph([n("a"), n("b", ["a"]), n("c", ["a"]), n("d", ["b", "c"]), n("x")]);
  it("visits shared ancestors once", () => {
    expect([...ancestorsOf(graph, "d")].sort()).toEqual(["a", "b", "c"]);
  });
  it("finds descendants", () => {
    expect([...descendantsOf(graph, "a")].sort()).toEqual(["b", "c", "d"]);
  });
  it("returns empty for isolated or unknown nodes", () => {
    expect(ancestorsOf(graph, "x").size).toBe(0);
    expect(ancestorsOf(graph, "nope").size).toBe(0);
  });
});

describe("topologicalSort (Kahn)", () => {
  it("orders prerequisites before dependents", () => {
    const { graph } = buildGraph([n("d", ["b", "c"]), n("c", ["a"]), n("b", ["a"]), n("a")]);
    const order = topologicalSort(graph);
    for (const id of graph.nodes) {
      for (const p of graph.prereqs.get(id)!) expect(order.indexOf(p)).toBeLessThan(order.indexOf(id));
    }
    expect(order).toHaveLength(4);
  });

  it("is deterministic", () => {
    const { graph } = buildGraph([n("b"), n("a"), n("c", ["a", "b"])]);
    expect(topologicalSort(graph)).toEqual(["a", "b", "c"]);
  });

  it("sorts only the requested subset", () => {
    const { graph } = buildGraph([n("a"), n("b", ["a"]), n("c", ["b"])]);
    expect(topologicalSort(graph, ["c", "b"])).toEqual(["b", "c"]);
  });

  it("ignores unknown ids in the subset", () => {
    const { graph } = buildGraph([n("a")]);
    expect(topologicalSort(graph, ["a", "zzz"])).toEqual(["a"]);
  });

  it("throws on a cyclic graph built by hand", () => {
    const graph = {
      nodes: new Set(["a", "b"]),
      prereqs: new Map([["a", ["b"]], ["b", ["a"]]]),
      dependents: new Map([["a", ["b"]], ["b", ["a"]]]),
    };
    expect(() => topologicalSort(graph)).toThrow(CycleError);
  });

  it("handles an empty graph", () => {
    const { graph } = buildGraph([]);
    expect(topologicalSort(graph)).toEqual([]);
  });
});

describe("depths", () => {
  it("computes longest prerequisite depth", () => {
    const { graph } = buildGraph([n("a"), n("b", ["a"]), n("c", ["a", "b"])]);
    expect(depths(graph).get("c")).toBe(2);
  });
});
