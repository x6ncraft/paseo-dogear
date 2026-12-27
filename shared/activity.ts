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

type Timing = { startedAt: string | null; prompt: string | null; heartbeat?: boolean };

// Paseo does not identify a turn's trigger. For cold starts, require both a
// registered heartbeat and a large gap between starts. First observation
// is provisional if neither the turn nor its waiting child has a timestamp.
const coldGap = 4 * 60 * 60_000;

export function activeSince(
  stamp: Timing | undefined,
  waiting: boolean,
  child: number | undefined,
  observed: number | undefined,
  lastActivityAt?: string,
  mark?: Decision,
) {
  const turn = time(stamp?.startedAt);
  const anchor = turn ?? (waiting ? child : undefined);
  // A wake-up starts a new turn, while steering updates the prompt mid-turn.
  // An already handled prompt belongs to an earlier task on automatic runs.
  const prompt = mark && mark.prompt === stamp?.prompt ? undefined : time(stamp?.prompt);
  if (prompt !== undefined) {
    const first = anchor ?? observed;
    if (stamp?.heartbeat && first !== undefined && first - prompt >= coldGap) return first;
    return turn === undefined ? prompt : Math.min(prompt, turn);
  }
  return anchor ?? observed ?? time(lastActivityAt) ?? Date.now();
}

export type ActivityClock = {
  settledPrompt?: string | null;
  observed?: number;
  runStart?: number;
  runPrompt?: string | null;
  waiting?: boolean;
  idleAt?: number;
};

// A child can disappear one snapshot before its parent resumes. Bridge only
// that handoff, never a confirmed completion or a different user request.
const handoff = 3000;

export function settleClock(
  previous: ActivityClock | undefined,
  prompt: string | null,
  finished: boolean,
  now: number,
): ActivityClock {
  if (previous?.settledPrompt === prompt && previous.observed === undefined) return previous;
  if (!finished && previous?.waiting && previous.runStart !== undefined) {
    const idleAt = previous.idleAt ?? now;
    if (now - idleAt < handoff) return { ...previous, idleAt, settledPrompt: prompt };
  }
  return { settledPrompt: prompt };
}

export function runningClock(
  previous: ActivityClock | undefined,
  stamp: Timing | undefined,
  options: { now: number; waiting: boolean; child?: number; mark?: Decision },
): ActivityClock {
  const { now, waiting, child, mark } = options;
  const resume =
    previous?.idleAt === undefined ||
    (now - previous.idleAt < handoff && (!stamp || previous.settledPrompt === stamp.prompt));
  const start = resume ? previous?.runStart : undefined;
  const observed = (resume ? previous?.observed : undefined) ?? now;
  const settledPrompt = previous?.settledPrompt;
  // During a refresh the displayed stamp can still belong to the last run.
  // Hold the clock, but do not treat that cached request as a new turn.
  if (!stamp) return resume ? { ...previous, observed } : { settledPrompt, observed };

  // Once anchored, a different child or turn cannot move this clock. Only
  // a changed prompt (including steering) can supply an earlier start.
  if (start !== undefined && previous?.runPrompt === stamp.prompt) {
    return { ...previous, waiting, idleAt: undefined };
  }
  const same = settledPrompt === stamp.prompt;
  const candidate = activeSince(
    {
      startedAt: stamp.startedAt,
      prompt: same ? null : stamp.prompt,
      heartbeat:
        stamp.heartbeat && previous?.runPrompt === undefined && settledPrompt === undefined,
    },
    waiting,
    child,
    observed,
    undefined,
    mark,
  );
  const anchored = time(stamp.startedAt) !== undefined || (waiting && child !== undefined);
  return {
    settledPrompt: same ? settledPrompt : undefined,
    runPrompt: anchored ? stamp.prompt : undefined,
    observed,
    runStart: start === undefined ? candidate : Math.min(start, candidate),
    waiting,
  };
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
