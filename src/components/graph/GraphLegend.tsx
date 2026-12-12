import { STATUS_META } from "@/components/ui/primitives";
import type { NodeState } from "./types";

export function GraphLegend() {
  const items: NodeState[] = ["mastered", "shaky", "gap", "unassessed", "learning"];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legend">
      {items.map((state) => (
        <li key={state} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: STATUS_META[state].colour }} />{STATUS_META[state].label}</li>
      ))}
    </ul>
  );
}
