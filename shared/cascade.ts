import {
  freshFinish,
  sameDecision,
  stateOf,
  type Change,
  type Decision,
  type Items,
} from "./state.ts";

export type Move = "done" | "inbox" | number;
export type Review = {
  status: string;
  prompt: string | null;
  attention: string | null;
  requiresAttention: boolean;
  attentionReason: string | null;
  blocked: boolean;
  error: boolean;
};

type Ref = { key: string; hostId: string };

// Only live, foreground refs are supplied. A missing link ends a branch, even
// when a more distant descendant is back in the original workspace.
export function familyFor(
  refs: ReadonlyMap<string, Ref>,
  workspaceOf: ReadonlyMap<string, string>,
  parentOf: ReadonlyMap<string, string>,
) {
  const children = new Map<string, string[]>();
  const helpers = new Set<string>();
  for (const [child, parent] of parentOf) {
    const ref = refs.get(child);
    const workspace = workspaceOf.get(child);
    if (
      child === parent ||
      !ref ||
      refs.get(parent)?.hostId !== ref.hostId ||
      !workspace ||
      workspaceOf.get(parent) !== workspace
    )
      continue;
    const list = children.get(parent) ?? [];
    list.push(child);
    children.set(parent, list);
    helpers.add(child);
  }
  return { children, helpers };
}

type Family = ReturnType<typeof familyFor>;
type Read = (key: string) => Review | undefined;

function mark(current: Review, until: number | null, origin: Decision["origin"]): Decision {
  const { prompt, attention, error } = current;
  return { prompt, attention, error, until, origin };
}

function lane(current: Review, saved: Decision | undefined, now: number) {
  return stateOf(current, saved, current.prompt, now, false, undefined, current.attention);
}

// The same visited set handles cycles, nested selections and duplicate refs.
function walk(family: Family, roots: Set<string>, visit: (key: string) => boolean) {
  const seen = new Set(roots);
  const stack = [...roots];
  while (stack.length) {
    for (const child of family.children.get(stack.pop()!) ?? []) {
      if (seen.has(child)) continue;
      seen.add(child);
      if (visit(child)) stack.push(child);
    }
  }
}

// Direct actions apply to the current turn. A descendant's separate decision
// or new request owns that branch. A finished node can still have open helpers.
export function planMove(
  family: Family,
  roots: Set<string>,
  target: Move,
  items: Items,
  read: Read,
  now: number,
): Change[] {
  const changes: Change[] = [];
  const until = target === "done" ? null : target;
  for (const key of roots) {
    const current = read(key);
    if (!current || current.blocked) return [];
    if (until === "inbox") {
      changes.push(
        family.helpers.has(key) ? { key, value: mark(current, 0, "reopened") } : { key },
      );
    } else {
      changes.push({ key, value: mark(current, until, "manual") });
    }
  }
  if (until === "inbox") return changes;
  walk(family, roots, (key) => {
    const saved = items[key];
    if (saved?.origin === "reopened" || saved?.origin === "renewal") return false;
    const current = read(key);
    if (!current || current.blocked) return false;
    if (
      saved &&
      (saved.prompt !== current.prompt ||
        freshFinish(current, saved, current.attention) !== undefined)
    )
      return false;
    const state = lane(current, saved, now);
    if (state === "done") return true;
    if (state === "running" || (state === "inbox" && current.error)) return false;
    if (state === "later" && saved?.origin !== "parent") return false;
    const value = mark(current, until, "parent");
    if (!sameDecision(saved, value)) changes.push({ key, value });
    return true;
  });
  return changes;
}

// Process each legacy decision only with its own unclaimed subtree. An
// existing child decision starts a separate boundary. Seal the parent and
// capture each child's own unread notification in the same settings revision.
export function legacyChanges(family: Family, items: Items, read: Read, now: number) {
  const changes: Change[] = [];
  for (const root of family.children.keys()) {
    const saved = items[root];
    if (!saved || saved.origin !== undefined) continue;
    const parent = read(root);
    if (!parent || parent.blocked) continue;
    const state = lane(parent, saved, now);
    if (state !== "done" && state !== "later") continue;
    const batch: Change[] = [];
    let complete = true;
    walk(family, new Set([root]), (key) => {
      if (items[key]) return false;
      const current = read(key);
      if (!current) {
        complete = false;
        return false;
      }
      if (
        current.blocked ||
        current.error ||
        current.prompt !== null ||
        (current.status !== "idle" && current.status !== "closed")
      )
        return false;
      batch.push({ key, value: mark(current, saved.until, "parent") });
      return true;
    });
    if (complete && batch.length) {
      changes.push({ key: root, value: { ...saved, origin: "manual" } }, ...batch);
    }
  }
  return changes;
}
