import { memo, useMemo } from "react";
import ReactFlow, { Background, Controls, Handle, MarkerType, MiniMap, Position, type Edge, type Node, type NodeProps } from "reactflow";
import "reactflow/dist/style.css";
import type { CurriculumIndex } from "@/lib/curriculum";
import { depths } from "@/lib/graph/dag";
import { STATUS_META } from "@/components/ui/primitives";
import type { MasteryStatus } from "@/lib/diagnostic/engine";
import { cn } from "@/lib/utils";

export type NodeState = MasteryStatus | "learning";

interface ConceptNodeData {
  name: string;
  slug: string;
  semester: number;
  state: NodeState;
  mastery?: number;
  onPath: boolean;
  dim: boolean;
  selected: boolean;
}

const ConceptNodeView = memo(function ConceptNodeView({ data }: NodeProps<ConceptNodeData>) {
  const meta = STATUS_META[data.state];
  return (
    <div
      className={cn(
        "card-solid w-[176px] rounded-2xl px-3 py-2.5 text-left shadow-glass transition",
        data.dim && "opacity-30",
        data.selected && "ring-2 ring-brand",
        data.onPath && "ring-2 ring-offset-1 ring-brand",
        data.state === "gap" && "animate-pulseRing",
      )}
      style={{ borderLeft: `5px solid ${meta.colour}` }}
      role="button"
      aria-label={`${data.name}, ${meta.label}${data.mastery != null ? `, ${Math.round(data.mastery * 100)} percent` : ""}`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-slate-400" />
      <p className="truncate text-sm font-semibold">{data.name}</p>
      <div className="mt-1 flex items-center justify-between">
        <span className="font-mono text-[10px] text-muted-fg">{data.slug}</span>
        <span className="font-mono text-[11px] font-medium" style={{ color: meta.colour }}>
          {data.mastery != null ? `${Math.round(data.mastery * 100)}%` : `S${data.semester}`}
        </span>
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-slate-400" />
    </div>
  );
});

const nodeTypes = { concept: ConceptNodeView };
const HEX: Record<NodeState, string> = { mastered: "#16a34a", shaky: "#f59e0b", gap: "#eb2f33", unassessed: "#94a3b8", learning: "#2c99d6" };

interface Props {
  idx: CurriculumIndex;
  /** Concepts to render (after search / filters). */
  visibleIds: Set<string>;
  states: Map<string, NodeState>;
  mastery: Map<string, number>;
  pathIds?: Set<string>;
  highlightIds?: Set<string>;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  height?: string;
  minimap?: boolean;
}

/** Layered left-to-right layout: column = prerequisite depth, row = order within the column. */
function layout(idx: CurriculumIndex, ids: string[]) {
  const d = depths(idx.graph);
  const cols = new Map<number, string[]>();
  for (const id of ids) cols.set(d.get(id) ?? 0, [...(cols.get(d.get(id) ?? 0) ?? []), id]);
  const pos = new Map<string, { x: number; y: number }>();
  for (const [col, list] of cols) {
    list.sort((a, b) => (idx.byId.get(a)!.semester - idx.byId.get(b)!.semester) || idx.byId.get(a)!.name.localeCompare(idx.byId.get(b)!.name));
    list.forEach((id, row) => pos.set(id, { x: col * 215, y: row * 96 }));
  }
  return pos;
}

export function KnowledgeGraph({ idx, visibleIds, states, mastery, pathIds, highlightIds, selectedId, onSelect, height = "70vh", minimap = typeof window !== "undefined" && window.innerWidth >= 768 }: Props) {
  const { nodes, edges } = useMemo(() => {
    const ids = idx.curriculum.concepts.map((c) => c.id).filter((id) => visibleIds.has(id));
    const pos = layout(idx, ids);
    const dimming = !!highlightIds && highlightIds.size > 0;
    const nodes: Node<ConceptNodeData>[] = ids.map((id) => {
      const c = idx.byId.get(id)!;
      return {
        id, type: "concept", position: pos.get(id)!,
        data: {
          name: c.name, slug: c.slug, semester: c.semester, state: states.get(id) ?? "unassessed", mastery: mastery.get(id),
          onPath: pathIds?.has(id) ?? false, dim: dimming && !highlightIds!.has(id), selected: selectedId === id,
        },
      };
    });
    const edges: Edge[] = [];
    for (const id of ids) {
      for (const p of idx.graph.prereqs.get(id) ?? []) {
        if (!visibleIds.has(p)) continue;
        const onPath = !!pathIds && pathIds.has(id) && pathIds.has(p);
        edges.push({
          id: `${p}->${id}`, source: p, target: id, animated: onPath,
          markerEnd: { type: MarkerType.ArrowClosed, color: onPath ? "#2c99d6" : "#94a3b8" },
          style: { stroke: onPath ? "#2c99d6" : "#94a3b8", strokeWidth: onPath ? 2.5 : 1.25, opacity: dimming && !(highlightIds!.has(id) && highlightIds!.has(p)) ? 0.2 : 1 },
        });
      }
    }
    return { nodes, edges };
  }, [idx, visibleIds, states, mastery, pathIds, highlightIds, selectedId]);

  return (
    <div style={{ height }} className="card-solid w-full overflow-hidden rounded-xl2" aria-label="Knowledge dependency graph">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, n) => onSelect?.(n.id)}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.2}
        maxZoom={1.6}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        panOnScroll={false}
        zoomOnPinch
        panOnDrag
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} color="rgba(148,163,184,0.25)" />
        <Controls showInteractive={false} position="bottom-left" />
        {minimap && <MiniMap pannable zoomable nodeColor={(n) => HEX[(n.data as ConceptNodeData).state]} />}
      </ReactFlow>
    </div>
  );
}

export function GraphLegend() {
  const items: NodeState[] = ["mastered", "shaky", "gap", "unassessed", "learning"];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legend">
      {items.map((s) => (
        <li key={s} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: STATUS_META[s].colour }} />{STATUS_META[s].label}</li>
      ))}
    </ul>
  );
}
