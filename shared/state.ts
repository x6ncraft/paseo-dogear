/** A decision covers one user request. No decision, including pre-install history, means open. */
export type Lane = "inbox" | "running" | "later" | "done";
export type Decision = {
  prompt: string | null;
  until: number | null;
  error: boolean;
};
export type Items = Record<string, Decision>;
export type Signal = {
  status: string;
  backgroundWork?: { count: number } | null;
  attentionReason: string | null;
};
export type Change = { key: string; value?: Decision };
export const lanes: Lane[] = ["inbox", "running", "later", "done"];

export type InputKind = "question" | "permission";

// A plan confirmation needs a response just like a question. Mixed requests
// stay in this category until the last question or plan has been answered.
export function pendingInput(requests?: readonly { kind: string }[] | null): InputKind | undefined {
  if (!requests?.length) return;
  return requests.some((r) => r.kind === "question" || r.kind === "plan")
    ? "question"
    : "permission";
}

export function inputOf(a: { attentionReason?: string | null }, pending?: InputKind) {
  return pending ?? (a.attentionReason === "permission" ? "permission" : undefined);
}

export function isError(a: Signal) {
  return a.status === "error" || a.attentionReason === "error";
}
export function busy(a: Pick<Signal, "status" | "backgroundWork">, waiting = false) {
  return (
    a.status === "running" ||
    a.status === "initializing" ||
    (a.backgroundWork?.count ?? 0) > 0 ||
    waiting
  );
}

// Only infer waits along live links in the same workspace. Once an ancestor
// was visited, its whole chain is covered, including malformed cycles.
export function waitingParents(
  active: ReadonlySet<string>,
  parentOf: ReadonlyMap<string, string>,
  workspaceOf: ReadonlyMap<string, string>,
) {
  const waiting = new Set<string>();
  for (const key of active) {
    const workspace = workspaceOf.get(key);
    if (!workspace) continue;
    let parent = parentOf.get(key);
    while (
      parent &&
      parent !== key &&
      workspaceOf.get(parent) === workspace &&
      !waiting.has(parent)
    ) {
      waiting.add(parent);
      parent = parentOf.get(parent);
    }
  }
  return waiting;
}
export function stateOf(
  a: Signal,
  mark: Decision | undefined,
  prompt: string | null | undefined,
  now: number,
  waiting = false,
  pending?: InputKind,
): Lane {
  if (inputOf(a, pending)) return "inbox";
  if (busy(a, waiting) && !isError(a)) return "running";
  if (!mark || (isError(a) && !mark.error)) return "inbox";
  // Reading and renaming change updatedAt. Only a new human prompt invalidates a decision.
  // undefined means that the request stamp is unavailable. Never hide an unverified turn.
  if (prompt === undefined || prompt !== mark.prompt) return "inbox";
  if (mark.until === null) return "done";
  return mark.until > now ? "later" : "inbox";
}

export function apply(items: Items, changes: Change[]): Items {
  const next = { ...items };
  for (const { key, value } of changes) {
    if (value) next[key] = value;
    else delete next[key];
  }
  return next;
}
export function reverse(items: Items, changes: Change[]): Change[] {
  return changes.map(({ key }) => ({ key, value: items[key] }));
}
export const delays = ["hour", "three", "evening", "tomorrow", "monday"] as const;
export type Delay = (typeof delays)[number];
export function due(now: number, preset: Delay): number {
  if (preset === "hour" || preset === "three") return now + (preset === "hour" ? 1 : 3) * 3600000;
  const d = new Date(now);
  if (preset === "evening") return d.setHours(18, 0, 0, 0);
  d.setDate(d.getDate() + (preset === "tomorrow" ? 1 : 7 - ((d.getDay() + 6) % 7)));
  return d.setHours(9, 0, 0, 0);
}

export function agentKey(ref: { hostId: string; id: string }) {
  return JSON.stringify([ref.hostId, ref.id]);
}

/** Undo only if each edited entry still matches this client's last committed change. */
export function canUndo(items: Items, writes: Change[]): boolean {
  return writes.every(({ key, value }) => {
    const now = items[key];
    return (
      now?.prompt === value?.prompt && now?.until === value?.until && now?.error === value?.error
    );
  });
}
