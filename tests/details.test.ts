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
test("active turn timestamp wins; waiting falls back to prompt, child, observation then activity", () => {
  const start = { startedAt: iso(50), prompt: iso(30) };
  assert.equal(activeSince(start, true, 60, 70, iso(80)), 50);
  assert.equal(activeSince({ ...start, startedAt: null }, true, 60, 70, iso(80)), 30);
  assert.equal(activeSince({ ...start, startedAt: null }, false, 60, 70, iso(80)), 70);
  assert.equal(activeSince({ startedAt: null, prompt: "invalid" }, true, 60, 70, iso(80)), 60);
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
