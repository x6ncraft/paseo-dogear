import type { Decision } from "./state.ts";

type ClockLabels = { seconds: string; minutes: string; hours: string; remainder: string };

export function duration(ms: number, units: ClockLabels) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return seconds + units.seconds;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + units.minutes;
  const part = minutes % 60;
  return Math.floor(minutes / 60) + units.hours + (part ? " " + part + units.remainder : "");
}

function time(iso?: string | null) {
  if (!iso) return;
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : undefined;
}

export function activeSince(
  stamp: { startedAt: string | null; prompt: string | null } | undefined,
  waiting: boolean,
  child: number | undefined,
  observed: number | undefined,
  lastActivityAt: string,
  mark?: Decision,
) {
  const turn = time(stamp?.startedAt);
  // A wake-up starts a new turn, while steering updates the prompt mid-turn.
  // An already handled prompt belongs to an earlier task on automatic runs.
  const prompt = mark && mark.prompt === stamp?.prompt ? undefined : time(stamp?.prompt);
  if (prompt !== undefined) return turn === undefined ? prompt : Math.min(prompt, turn);
  return turn ?? (waiting ? child : undefined) ?? observed ?? time(lastActivityAt) ?? Date.now();
}

// Propagate only real turn starts, stopping at workspace boundaries and cycles.
export function childStarts(
  running: Iterable<{ key: string; startedAt?: string | null }>,
  parents: ReadonlyMap<string, string>,
  workspaces: ReadonlyMap<string, string>,
) {
  const earliest = new Map<string, number>();
  for (const { key, startedAt } of running) {
    const start = time(startedAt);
    const workspace = workspaces.get(key);
    if (start === undefined || !workspace) continue;
    let parent = parents.get(key);
    while (
      parent &&
      parent !== key &&
      workspaces.get(parent) === workspace &&
      start < (earliest.get(parent) ?? Infinity)
    ) {
      earliest.set(parent, start);
      parent = parents.get(parent);
    }
  }
  return earliest;
}
