/** A decision covers one user request. No decision, including pre-install history, means open. */
export type Lane = "inbox" | "running" | "later" | "done";
export const origins = ["manual", "parent", "reopened", "renewal"] as const;
export type Decision = {
  origin?: (typeof origins)[number];
  prompt: string | null;
  attention?: string | null;
  until: number | null;
  error: boolean;
};
export type Items = Record<string, Decision>;

// A pin belongs to the chat, not the prompt. Only a direct action releases
// it. Before origins existed, snoozes were manual and renewals used the
// completion timestamp itself as their queue time.
export function pinned(mark: Decision | undefined) {
  if (!mark) return false;
  if (mark.origin === "reopened") return true;
  if (mark.until === null) return false;
  return (
    mark.origin === "manual" ||
    (mark.origin === undefined && (!mark.attention || Date.parse(mark.attention) !== mark.until))
  );
}
export type Signal = {
  status: string;
  backgroundWork?: { count: number; runningCount?: number; heartbeatCount?: number } | null;
  requiresAttention?: boolean;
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
// Paseo also initializes a closed tab to restore history without starting a turn.
export function busy(a: Pick<Signal, "status" | "backgroundWork">, waiting = false) {
  return (
    a.status === "running" ||
    (a.backgroundWork?.runningCount ?? a.backgroundWork?.count ?? 0) > 0 ||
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
// A schedule can finish without a new user message. Use only Paseo's
// completion timestamp, never a read/rename timestamp or a permission event.
export function freshFinish(
  a: Pick<Signal, "requiresAttention" | "attentionReason">,
  mark: Decision | undefined,
  attention?: string | null,
) {
  if (!mark || !a.requiresAttention || a.attentionReason !== "finished" || !attention) return;
  const finish = Date.parse(attention);
  if (!Number.isFinite(finish)) return;
  // A slower device can still have the notification preceding a newer decision.
  if (mark.attention && finish <= Date.parse(mark.attention)) return;
  return finish;
}

export function stateOf(
  a: Signal,
  mark: Decision | undefined,
  prompt: string | null | undefined,
  now: number,
  waiting = false,
  pending?: InputKind,
  attention?: string | null,
): Lane {
  if (inputOf(a, pending)) return "inbox";
  if (busy(a, waiting) && !isError(a)) return "running";
  if (!mark || (isError(a) && !mark.error)) return "inbox";
  // undefined means that the request stamp is unavailable. Never hide an unverified turn.
  if (prompt === undefined || prompt !== mark.prompt) return "inbox";
  if (freshFinish(a, mark, attention) !== undefined) return "inbox";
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

export function sameDecision(a: Decision | undefined, b: Decision | undefined) {
  return (
    a?.prompt === b?.prompt &&
    a?.until === b?.until &&
    a?.error === b?.error &&
    a?.attention === b?.attention &&
    a?.origin === b?.origin
  );
}

/** Undo only if each edited entry still matches this client's last committed change. */
export function canUndo(items: Items, writes: Change[]): boolean {
  return writes.every(({ key, value }) => sameDecision(items[key], value));
}
