import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import {
  agentKey,
  inputOf,
  isError,
  pinned,
  type Decision,
  type InputKind,
  type Lane,
} from "./state.ts";
import type { Family } from "./cascade.ts";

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

// v0.3.1 could leave a helper folded after its parent returned to Inbox.
// Recover on read only: an unavailable owner is not evidence of cancellation.
// A real reminder can belong to a grandparent across a completed intermediate.
export function reconcileReminders(
  family: Family,
  raw: ReadonlyMap<string, Lane>,
  decision: (key: string) => Decision | undefined,
) {
  const lanes = new Map(raw);
  for (const [key, lane] of raw) {
    if (lane !== "later") continue;
    const mark = decision(key);
    if (mark?.origin !== "parent") continue;
    let open = false;
    for (let p = family.parents.get(key); p; p = family.parents.get(p)) {
      const owner = decision(p);
      if (!raw.has(p) || (owner?.origin !== "parent" && owner?.until === mark.until)) {
        open = false;
        break;
      }
      if (raw.get(p) === "inbox") open = true;
      if (pinned(owner)) break;
    }
    if (open) lanes.set(key, "inbox");
  }
  return lanes;
}

// Use every live lane, including hidden ancestors. A finished middle node
// cannot split one open task into two inbox entries.
export function visible(
  key: string,
  family: Family,
  lanes: ReadonlyMap<string, Lane>,
  helpers: boolean,
  input: InputKind | undefined,
  mark: Decision | undefined,
) {
  const lane = lanes.get(key);
  if (!lane) return false;
  if (helpers || input || !family.parents.has(key)) return true;
  if (pinned(mark) && (lane === "inbox" || lane === "later")) return true;
  if (lane !== "inbox") return false;
  for (let p = family.parents.get(key); p; p = family.parents.get(p)) {
    const parent = lanes.get(p);
    if (parent === "running" || parent === "inbox") return false;
  }
  return true;
}

export function queuedAt(
  createdAt: string,
  prompt: string | null | undefined,
  mark: Decision | undefined,
  now: number,
  finishedAt?: number,
) {
  const expiredUntil =
    mark && mark.prompt === prompt && mark.until !== null && mark.until <= now ? mark.until : 0;
  return Math.max(Date.parse(prompt ?? createdAt), expiredUntil, Math.min(finishedAt ?? 0, now));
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
  input: (a: T) => InputKind | undefined = inputOf,
) {
  const priority = (a: T) => Number(!!input(a) || isError(a));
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

// Workspace and project refs can have identical host/id pairs. An unassigned
// project gets a real, draggable key ("p:"). Flat lists never store group keys.
export function groupKey(
  mode: "byWorkspace" | "byProject" | "noGrouping",
  workspace: string,
  project: string,
) {
  return mode === "byWorkspace" ? "w:" + workspace : mode === "byProject" ? "p:" + project : "all";
}

export function manualGroups(keys: string[], saved: readonly string[]) {
  const ranks = new Map(saved.map((key, i) => [key, i]));
  // Stable sort keeps unranked groups in their natural arrival order.
  return keys.sort((a, b) => (ranks.get(a) ?? -1) - (ranks.get(b) ?? -1));
}

// Rebase only visible slots on today's screen order, including new arrivals.
// Hidden hosts, other lanes and the other grouping mode keep their slots.
export function freezeOrder(saved: readonly string[], visible: readonly string[]) {
  const ranked = new Set(saved),
    members = new Set(visible);
  const slots = [...visible.filter((key) => !ranked.has(key)), ...ranked];
  let i = 0;
  return slots.map((key) => (members.has(key) ? visible[i++] : key));
}

// Permute a subset within the current lane, or all visible group keys.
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
  const members = new Set(group);
  let i = 0;
  return freezeOrder(saved, list).map((key) => (members.has(key) ? next[i++] : key));
}
