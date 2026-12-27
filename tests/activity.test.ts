import assert from "node:assert/strict";
import { test } from "node:test";
import { runningClock, settleClock } from "../shared/activity.ts";
import { type Decision } from "../shared/state.ts";

const minute = 60_000;
const hour = 60 * minute;
const start = 24 * hour;
const iso = (t: number) => new Date(t).toISOString();
const old = iso(start - 16 * hour);
const turn = (at: number, prompt = old, heartbeat = true) => ({
  startedAt: iso(at),
  prompt,
  heartbeat,
});
const waiting = { startedAt: null, prompt: old, heartbeat: true };
const first = { now: start + 12_000, waiting: false };

test("a settled Inbox prompt does not age a later heartbeat, schedule or peer wake", () => {
  for (const heartbeat of [false, true]) {
    const idle = settleClock(undefined, old, false, start - minute);
    const run = runningClock(idle, turn(start, old, heartbeat), first);
    assert.equal(run.runStart, start);
    const wait = runningClock(
      run,
      { ...waiting, heartbeat },
      {
        now: start + 16 * minute,
        waiting: true,
        child: start + 4 * minute,
      },
    );
    assert.equal(wait.runStart, start);
    const wake = runningClock(wait, turn(start + 19 * minute, old, heartbeat), {
      now: start + 20 * minute,
      waiting: false,
    });
    assert.equal(wake.runStart, start);
    const done = settleClock(wake, old, true, start + 21 * minute);
    assert.equal(done.runStart, undefined);
    const again = start + hour;
    assert.equal(
      runningClock(done, turn(again, old, heartbeat), {
        now: again + minute,
        waiting: false,
      }).runStart,
      again,
    );
  }
});

test("cold heartbeat requires a large gap between starts and keeps the first real anchor", () => {
  assert.equal(runningClock(undefined, turn(start), first).runStart, start);
  const child = start + 4 * minute;
  const cold = runningClock(undefined, waiting, { now: start + 17 * minute, waiting: true, child });
  assert.equal(cold.runStart, child);
  assert.equal(
    runningClock(cold, turn(start + 19 * minute), {
      now: start + 20 * minute,
      waiting: false,
    }).runStart,
    child,
  );
  // No heartbeat signal, no basis for discarding an old human task.
  assert.equal(runningClock(undefined, turn(start, old, false), first).runStart, Date.parse(old));
  // A very old *running* turn is not a new wake-up.
  assert.equal(
    runningClock(undefined, turn(Date.parse(old) + minute), first).runStart,
    Date.parse(old),
  );
});

test("a heartbeat registration cannot shorten a human task or switch clocks mid-run", () => {
  for (const minutes of [30, 60, 90]) {
    const prompt = iso(start - minutes * minute);
    const cold = runningClock(undefined, turn(start, prompt), first);
    assert.equal(cold.runStart, Date.parse(prompt));
    assert.equal(
      runningClock(cold, turn(start + 6 * hour, prompt), {
        now: start + 6 * hour,
        waiting: false,
      }).runStart,
      cold.runStart,
    );
  }
});

test("a cold heartbeat with no timestamps uses first observation until the host gives a start", () => {
  const cold = runningClock(undefined, waiting, { ...first, waiting: true });
  assert.equal(cold.runStart, first.now);
  const later = runningClock(cold, waiting, { now: start + minute, waiting: true });
  assert.equal(later.runStart, first.now);
  const precise = runningClock(later, waiting, {
    now: start + 2 * minute,
    waiting: true,
    child: start,
  });
  assert.equal(precise.runStart, start);
  const human = runningClock(undefined, { ...waiting, prompt: iso(start - hour) }, first);
  assert.equal(human.runStart, start - hour);
});

test("joining a child already at work cannot move the parent's run start backwards", () => {
  const run = runningClock(settleClock(undefined, old, false, start - minute), turn(start), first);
  const wait = runningClock(run, waiting, {
    now: start + minute,
    waiting: true,
    child: start - hour,
  });
  assert.equal(wait.runStart, start);
});

test("a new human request replaces the settled prompt and steering preserves its start", () => {
  const idle = settleClock(undefined, old, false, start - minute);
  const run = runningClock(idle, turn(start + 500, iso(start)), first);
  assert.equal(run.settledPrompt, undefined);
  assert.equal(run.runStart, start);
  const steer = iso(start + 5 * minute);
  const steered = runningClock(run, turn(start + 500, steer), {
    waiting: false,
    now: start + 6 * minute,
  });
  const wait = runningClock(
    steered,
    { ...waiting, prompt: steer },
    {
      now: start + 20 * minute,
      waiting: true,
      child: start + 10 * minute,
    },
  );
  const wake = runningClock(wait, turn(start + 50 * minute, steer), {
    now: start + 55 * minute,
    waiting: false,
  });
  for (const step of [steered, wait, wake]) assert.equal(step.runStart, start);
});

test("reopened and renewed prompts count from the next automatic turn, even on cold start", () => {
  for (const origin of ["reopened", "renewal", "manual", "parent"] as const) {
    const mark: Decision = { prompt: old, origin, error: false, until: 0 };
    const run = runningClock(undefined, turn(start, old, false), { ...first, mark });
    assert.equal(run.runStart, start);
    const changed = runningClock(undefined, turn(start, iso(start - minute)), { ...first, mark });
    assert.equal(changed.runStart, start - minute);
  }
});

test("late snapshots refine first observation without resetting a continuous run", () => {
  const idle = settleClock(undefined, old, false, start - minute);
  const fetching = runningClock(idle, undefined, first);
  assert.equal(fetching.observed, first.now);
  assert.equal(fetching.settledPrompt, old);
  const noTurn = runningClock(fetching, waiting, { now: start + minute, waiting: true });
  assert.equal(noTurn.runStart, first.now);
  const ready = runningClock(noTurn, turn(start), { now: start + 2 * minute, waiting: false });
  assert.equal(ready.runStart, start);
  const stale = runningClock(ready, undefined, { now: start + 3 * minute, waiting: true });
  assert.equal(stale.runStart, start);
});

test("bridge a brief child handoff only until a finish, a new prompt or a real pause", () => {
  const wait = runningClock(undefined, waiting, { ...first, waiting: true, child: start });
  const end = start + minute;
  const quiet = settleClock(wait, old, false, end);
  const next = { now: end + 500, waiting: false };
  assert.equal(runningClock(quiet, turn(end), next).runStart, start);
  const finished = settleClock(wait, old, true, end);
  assert.equal(runningClock(finished, turn(end), next).runStart, end);
  assert.equal(runningClock(quiet, turn(end, iso(end)), next).runStart, end);
  assert.equal(
    runningClock(quiet, turn(end + minute), { ...next, now: end + minute }).runStart,
    end + minute,
  );
});
