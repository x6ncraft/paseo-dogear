import { pinned, sameDecision, stateOf, type Change, type Decision, type Items } from "./state.ts";

export type Move = "done" | "inbox" | number;
export type Review = {
  workspace?: string;
  parent?: string;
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
  const parents = new Map<string, string>();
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
    parents.set(child, parent);
  }
  // A malformed loop needs a visible root, not just a traversal limit.
  const visited = new Set<string>();
  for (const key of parents.keys()) {
    if (visited.has(key)) continue;
    const path = new Set<string>();
    let cursor: string | undefined = key;
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor);
      path.add(cursor);
      cursor = parents.get(cursor);
    }
    if (cursor && path.has(cursor)) {
      // Choose the same break even when the SDK changes its sort order.
      let root = cursor;
      for (let p = parents.get(cursor)!; p !== cursor; p = parents.get(p)!) {
        if (p > root) root = p;
      }
      parents.delete(root);
    }
  }
  for (const [child, parent] of parents) {
    const list = children.get(parent) ?? [];
    list.push(child);
    children.set(parent, list);
  }
  return { children, parents };
}

export type Family = ReturnType<typeof familyFor>;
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

// Clearing an inherited snooze under an unsealed legacy Done would invite
// backfill to claim it again. Keep a non-pinned open decision in that case.
function needsOpenMark(family: Family, key: string, items: Items, roots: Set<string>) {
  for (let p = family.parents.get(key); p && !roots.has(p); p = family.parents.get(p)) {
    if (items[p]?.until === null && !items[p].origin) return true;
  }
  return false;
}

// All three moves walk the same branches. A user pin or a live blocker owns
// its subtree. A changed prompt, unread finish or settled error does not.
export function planMove(
  family: Family,
  roots: Set<string>,
  target: Move,
  items: Items,
  read: Read,
  now: number,
): Change[] {
  const changes: Change[] = [];
  const cascade = new Set<string>();
  const until = target === "done" ? null : target;
  for (const key of roots) {
    const current = read(key);
    if (!current || current.blocked) return [];
    if (until === "inbox") {
      changes.push(
        family.parents.has(key) ? { key, value: mark(current, 0, "reopened") } : { key },
      );
      if (lane(current, items[key], now) === "later") cascade.add(key);
    } else {
      changes.push({ key, value: mark(current, until, "manual") });
      cascade.add(key);
    }
  }
  let complete = true;
  walk(family, cascade, (key) => {
    const saved = items[key];
    if (roots.has(key) || pinned(saved)) return false;
    const current = read(key);
    if (!current) {
      complete = false;
      return false;
    }
    if (current.blocked) return false;
    const state = lane(current, saved, now);
    if (state === "running") return false;
    if (until === "inbox") {
      if (state === "later" && saved?.origin === "parent") {
        changes.push(
          needsOpenMark(family, key, items, roots)
            ? { key, value: mark(current, 0, "parent") }
            : { key },
        );
      }
      return true;
    }
    if (state === "done") return true;
    const value = mark(current, until, "parent");
    if (!sameDecision(saved, value)) changes.push({ key, value });
    return true;
  });
  return complete ? changes : [];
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
