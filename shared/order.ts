import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { agentKey, isError, type Decision } from "./state.ts";

type Relation = Pick<
  PluginAgentSnapshot,
  "background" | "hostId" | "workspace" | "parentAgent" | "parentAgentId"
>;

export function parentKey(a: Relation) {
  return (
    a.parentAgent?.key ??
    (a.parentAgentId ? agentKey({ hostId: a.hostId, id: a.parentAgentId }) : null)
  );
}

// The live collection excludes archived agents. A parent reference alone cannot
// tell us whether the parent is still visible or belongs to this workspace.
export function visible(a: Relation, workspaceOf: ReadonlyMap<string, string>, helpers: boolean) {
  if (a.background) return false;
  const parent = parentKey(a);
  return helpers || !parent || workspaceOf.get(parent) !== a.workspace.key;
}

export function queuedAt(
  createdAt: string,
  prompt: string | null | undefined,
  mark: Decision | undefined,
  now: number,
) {
  const expiredUntil =
    mark && mark.prompt === prompt && mark.until !== null && mark.until <= now ? mark.until : 0;
  return Math.max(Date.parse(prompt ?? createdAt), expiredUntil);
}

type SortAgent = Pick<
  PluginAgentSnapshot,
  "ref" | "lastActivityAt" | "status" | "attentionReason" | "createdAt"
>;
export function compareChats<T extends SortAgent>(
  sort: "queued" | "recent" | "manual",
  manualRanks: ReadonlyMap<string, number>,
  later: boolean,
  deadline: (a: T) => number,
  entered: (a: T) => number,
) {
  const priority = (a: T) => Number(a.attentionReason === "permission" || isError(a));
  return (a: T, b: T) => {
    const x = a.ref.key,
      y = b.ref.key;
    if (sort === "manual") {
      const delta = (manualRanks.get(x) ?? -1) - (manualRanks.get(y) ?? -1);
      if (delta) return delta;
    } else if (later) {
      const delta = deadline(a) - deadline(b);
      if (delta) return delta;
    } else {
      const delta = priority(b) - priority(a);
      if (delta) return delta;
    }
    if (sort === "recent") {
      const delta = Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt);
      if (delta) return delta;
    }
    return entered(b) - entered(a) || (x < y ? -1 : x > y ? 1 : 0);
  };
}

// Materialize the new arrivals in this list, then permute just the group's
// slots. Never reconstruct the shared order from a filtered client snapshot.
export function reorder(
  saved: readonly string[],
  list: readonly string[],
  group: readonly string[],
  from: number,
  to: number,
) {
  if (from === to || !group[from] || !group[to]) return saved;
  const next = [...group];
  next.splice(to, 0, ...next.splice(from, 1));
  const ranked = new Set(saved),
    members = new Set(group);
  const all = [...list.filter((key) => !ranked.has(key)), ...ranked];
  let i = 0;
  return all.map((key) => (members.has(key) ? next[i++] : key));
}
