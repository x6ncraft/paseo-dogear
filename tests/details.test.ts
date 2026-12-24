import assert from "node:assert/strict";
import { test } from "node:test";
import { shortPath } from "../shared/path.ts";
import { duration, activeSince, childStarts } from "../shared/activity.ts";

test("home paths collapse only at directory boundaries and retain the end", () => {
  assert.equal(shortPath("/Users/demo"), "~");
  assert.equal(shortPath("/Users/demo/code/project"), "~/code/project");
  assert.equal(
    shortPath("/Users/demo/Workspaces/Example Archive/Nested Folder/Documents/sample-book"),
    "~/…/Documents/sample-book",
  );
  assert.equal(shortPath("/home/me/work"), "/home/me/work");
  assert.equal(shortPath("/tmp/Users/demo"), "/tmp/Users/demo");
  assert.equal(shortPath("/"), "/");
  assert.equal(shortPath(), "");
  assert.ok(shortPath("/Users/demo/" + "a".repeat(70) + "end").endsWith("end"));
});

const en = { seconds: "s", minutes: "m", hours: "h", remainder: "m" };
const zh = { seconds: " 秒", minutes: " 分钟", hours: " 小时", remainder: " 分" };
test("active durations use clock time in both languages and clamp clock skew", () => {
  for (const [ms, e, c] of [
    [-5, "0s", "0 秒"],
    [12000, "12s", "12 秒"],
    [59999, "59s", "59 秒"],
    [60000, "1m", "1 分钟"],
    [3599999, "59m", "59 分钟"],
    [3600000, "1h", "1 小时"],
    [4320000, "1h 12m", "1 小时 12 分"],
  ] as const) {
    assert.equal(duration(ms, en), e);
    assert.equal(duration(ms, zh), c);
  }
});
const iso = (n: number) => new Date(n).toISOString();
test("an open request keeps the same clock through a child wait and new turns", () => {
  const prompt = iso(0);
  const start = (startedAt: string | null, waiting: boolean) =>
    activeSince({ startedAt, prompt }, waiting, 60_000, 120_000, iso(180_000));
  assert.equal(start(iso(500), false), 0);
  assert.equal(start(null, true), 0);
  assert.equal(start(null, false), 0);
  assert.equal(duration(900_000 - start(iso(900_000), false), en), "15m");
  assert.equal(start(iso(960_000), false), 0);
});

test("steering an active turn preserves its earlier start", () => {
  const stamp = { startedAt: iso(10), prompt: iso(30) };
  assert.equal(activeSince(stamp, false, undefined, 40, iso(50)), 10);
});

test("automatic work ignores a matching done or later prompt until the user asks again", () => {
  const prompt = iso(10);
  const day = 86_400_000;
  const turn = { startedAt: iso(day), prompt };
  const wait = { startedAt: null, prompt };
  for (const until of [null, 2 * day]) {
    const mark = { prompt, until, error: false };
    const observed = day + 90;
    const activity = iso(day + 100);
    assert.equal(activeSince(turn, false, undefined, observed, activity, mark), day);
    assert.equal(activeSince(wait, true, day + 60, observed, activity, mark), day + 60);
    assert.equal(activeSince(wait, false, day + 60, observed, activity, mark), observed);
    const followUp = { ...turn, prompt: iso(day - 50) };
    assert.equal(activeSince(followUp, false, undefined, observed, activity, mark), day - 50);
  }
});

test("promptless subagents use turn, waiting child, first observation, then activity", () => {
  const stamp = { startedAt: null, prompt: null };
  assert.equal(activeSince({ ...stamp, startedAt: iso(50) }, true, 60, 70, iso(80)), 50);
  assert.equal(activeSince(stamp, true, 60, 70, iso(80)), 60);
  assert.equal(activeSince(stamp, false, 60, 70, iso(80)), 70);
  assert.equal(activeSince({ ...stamp, prompt: "invalid" }, true, 60, 70, iso(80)), 60);
  assert.equal(activeSince({ startedAt: "invalid", prompt: iso(40) }, true, 60, 70, iso(80)), 40);
  assert.equal(activeSince(undefined, true, undefined, 70, iso(80)), 70);
  assert.equal(activeSince(undefined, false, undefined, undefined, iso(80)), 80);
});

test("the earliest same-workspace child anchors a wait, across nested helpers only", () => {
  const times = childStarts(
    [
      { key: "a", startedAt: iso(20) },
      { key: "b", startedAt: iso(10) },
      { key: "c", startedAt: iso(1) },
    ],
    new Map([
      ["a", "parent"],
      ["b", "a"],
      ["c", "parent"],
      ["parent", "root"],
    ]),
    new Map([
      ["a", "w"],
      ["b", "w"],
      ["parent", "w"],
      ["root", "remote"],
      ["c", "other"],
    ]),
  );
  assert.equal(times.get("parent"), 10);
  assert.equal(times.get("a"), 10);
  assert(!times.has("root"));
});
