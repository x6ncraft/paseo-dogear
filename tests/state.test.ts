import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  agentKey,
  apply,
  canUndo,
  busy,
  delays,
  due,
  isError,
  pendingInput,
  lanes,
  reverse,
  stateOf,
  waitingParents,
  type Change,
  type Decision,
  type Items,
  type Signal,
} from "../shared/state.ts";

const now = Date.parse("2024-02-29T13:00:00Z");
const first = "2021-04-01T08:00:00Z";
const next = "2024-02-29T12:59:00Z";
const idle: Signal = { status: "idle", attentionReason: null };
const failed: Signal = { status: "error", attentionReason: null };
const done: Decision = { prompt: first, until: null, error: false };
const later: Decision = { ...done, until: now + 3_600_000 };

describe("review queue", () => {
  test("the four lanes have a stable order", () => {
    assert.deepEqual(lanes, ["inbox", "running", "later", "done"]);
  });

  test("pre-install history stays open through reading, closing, and renaming", () => {
    const unread = {
      ...idle,
      attentionReason: "finished",
      requiresAttention: true,
      createdAt: first,
      updatedAt: first,
      title: "Draft",
    };
    const read = { ...unread, attentionReason: null, requiresAttention: false, updatedAt: next };
    for (const snapshot of [
      unread,
      read,
      { ...read, title: "Review" },
      { ...read, status: "closed" },
    ]) {
      assert.equal(stateOf(snapshot, undefined, first, now), "inbox");
      assert.equal(stateOf(snapshot, done, first, now), "done");
      assert.equal(stateOf(snapshot, later, first, now), "later");
    }
  });

  test("a new prompt reopens a completed or deferred item, even if already read", () => {
    for (const mark of [done, later]) {
      assert.equal(stateOf(idle, mark, next, now), "inbox");
      assert.equal(stateOf({ ...idle, status: "closed" }, mark, next, now), "inbox");
    }
  });

  test("an unavailable prompt stamp cannot hide a turn, even with a saved null stamp", () => {
    for (const mark of [
      undefined,
      done,
      later,
      { ...done, prompt: null },
      { ...later, prompt: null },
    ]) {
      assert.equal(stateOf(idle, mark, undefined, now), "inbox");
    }
    assert.equal(stateOf(idle, undefined, null, now), "inbox");
    assert.equal(stateOf(idle, done, null, now), "inbox");
    assert.equal(stateOf(idle, { ...done, prompt: null }, null, now), "done");
    assert.equal(stateOf(idle, { ...later, prompt: null }, null, now), "later");
    assert.equal(stateOf(idle, { ...done, prompt: null }, next, now), "inbox");
  });

  test("restoring a closed tab keeps the chat in its lane until a turn runs", () => {
    for (const [mark, lane] of [
      [undefined, "inbox"],
      [later, "later"],
      [done, "done"],
    ] as const) {
      for (const status of ["closed", "initializing", "idle"]) {
        const restoring = { ...idle, status };
        assert.equal(busy(restoring), false);
        assert.equal(stateOf(restoring, mark, first, now), lane);
      }
      const active = { ...idle, status: "running" };
      assert.equal(busy(active), true);
      assert.equal(isError(active), false);
      assert.equal(stateOf(active, mark, first, now), "running");
      assert.equal(stateOf(active, mark, next, now), "running");
    }
  });

  test("restoring a child tab does not start its parent's wait", () => {
    const parents = new Map([["child", "parent"]]);
    const spaces = new Map([["child", "ws"], ["parent", "ws"]]);
    for (const status of ["closed", "initializing", "idle", "running"]) {
      const active = new Set(busy({ status }) ? ["child"] : []);
      const waiting = waitingParents(active, parents, spaces).has("parent");
      assert.equal(waiting, status === "running");
      assert.equal(stateOf(idle, done, first, now, waiting), waiting ? "running" : "done");
    }
  });

  test("real work or a daemon wait still counts while a tab is initializing", () => {
    const loading = { ...idle, status: "initializing" };
    const working = { ...loading, backgroundWork: { count: 2, runningCount: 1 } };
    assert.equal(stateOf(working, done, first, now), "running");
    assert.equal(stateOf(loading, later, first, now, true), "running");
  });

  test("a stopped runtime needs an explicit decision", () => {
    for (const status of ["idle", "closed", "error"]) {
      const stopped = { ...idle, status, backgroundWork: { count: 0 } };
      assert.equal(busy(stopped), false);
      assert.equal(stateOf(stopped, undefined, first, now), "inbox");
    }
  });

  test("background work and daemon waitingOn keep idle agents active until their work ends", () => {
    const working = { ...idle, backgroundWork: { count: 1 } };
    assert.ok(busy(working));
    assert.ok(busy(idle, true));
    for (const mark of [undefined, done, later]) {
      assert.equal(stateOf(working, mark, first, now), "running");
      assert.equal(stateOf(idle, mark, first, now, true), "running");
      assert.equal(
        stateOf({ ...working, attentionReason: "permission" }, mark, first, now, true),
        "inbox",
      );
      assert.equal(stateOf(failed, mark, first, now, true), "inbox");
    }
    assert.equal(stateOf(idle, done, first, now, false), "done");
  });

  test("busy grandchildren keep local parents active, stopping at workspace boundaries and missing links", () => {
    const spaces = new Map([
      ["root", "alpha"],
      ["parent", "beta"],
      ["child", "beta"],
      ["leaf", "beta"],
    ]);
    const parents = new Map([
      ["leaf", "child"],
      ["child", "parent"],
      ["parent", "root"],
    ]);
    const waiting = waitingParents(new Set(["leaf"]), parents, spaces);
    assert.deepEqual(waiting, new Set(["parent", "child"]));
    assert.equal(stateOf(idle, undefined, first, now, waiting.has("parent")), "running");
    assert.equal(stateOf(idle, undefined, first, now, waiting.has("root")), "inbox");
    assert.equal(waitingParents(new Set(), parents, spaces).size, 0);
    spaces.delete("child");
    assert.equal(waitingParents(new Set(["leaf"]), parents, spaces).size, 0);
  });

  test("cyclic or shared parent chains terminate", () => {
    const workspaces = new Map(["a", "b", "c", "d"].map((k) => [k, "ws"]));
    const links = new Map([
      ["a", "b"],
      ["b", "c"],
      ["c", "b"],
      ["d", "b"],
    ]);
    assert.deepEqual(waitingParents(new Set(["a", "d"]), links, workspaces), new Set(["b", "c"]));
  });

  test("unanswered requests outrank running, waiting, done and later after attention clears", () => {
    const running = { ...idle, status: "running" };
    for (const kind of ["question", "plan", "tool", "mode", "other"]) {
      const input = pendingInput([{ kind }]);
      assert.equal(input, kind === "question" || kind === "plan" ? "question" : "permission");
      for (const mark of [undefined, done, later]) {
        assert.equal(stateOf(running, mark, first, now, true, input), "inbox");
        assert.equal(stateOf(idle, mark, first, now, false, input), "inbox");
      }
    }
    assert.equal(pendingInput([{ kind: "tool" }, { kind: "plan" }]), "question");
    assert.equal(stateOf(running, later, first, now, false, pendingInput([])), "running");
    assert.equal(stateOf(idle, later, first, now, false, pendingInput(null)), "later");
  });

  test("permission requests override activity and every prior decision", () => {
    for (const status of ["running", "idle", "closed", "error"]) {
      const pending = { status, attentionReason: "permission" };
      for (const mark of [undefined, done, later, { ...done, error: true }]) {
        assert.equal(stateOf(pending, mark, first, now), "inbox");
      }
    }
  });

  test("an error resurfaces a previous decision and stays actionable when read", () => {
    for (const signal of [failed, { ...idle, attentionReason: "error" }]) {
      assert.equal(isError(signal), true);
      assert.equal(stateOf(signal, done, first, now), "inbox");
      assert.equal(stateOf(signal, later, first, now), "inbox");
      assert.equal(stateOf(signal, { ...done, error: true }, first, now), "done");
      assert.equal(stateOf(signal, { ...later, error: true }, first, now), "later");
      assert.equal(stateOf(signal, { ...done, error: true }, next, now), "inbox");
    }
  });

  test("snooze expires at its deadline with no new activity or unread signal", () => {
    const deadline = now + 3_600_000;
    assert.equal(stateOf(idle, later, first, deadline - 1), "later");
    assert.equal(stateOf(idle, later, first, deadline), "inbox");
    assert.equal(stateOf(idle, later, first, deadline + 1), "inbox");
  });
});

describe("decision updates", () => {
  const a = agentKey({ hostId: "host-a", id: "chat-1" });
  const b = agentKey({ hostId: "host-b", id: "chat-1" });
  const c = agentKey({ hostId: "host-a", id: "chat-2" });

  test("keys survive a reconnect and cannot collide across delimiter boundaries", () => {
    assert.equal(a, agentKey({ id: "chat-1", hostId: "host-a" }));
    assert.notEqual(a, b);
    assert.notEqual(a, c);
    assert.notEqual(
      agentKey({ hostId: "host:region", id: "chat" }),
      agentKey({ hostId: "host", id: "region:chat" }),
    );
  });

  test("two hosts with the same chat ID can finish, defer, and reopen independently", () => {
    const marked = apply({}, [
      { key: a, value: done },
      { key: b, value: later },
    ]);
    const reopened = apply(marked, [{ key: a }]);
    assert.deepEqual(marked, { [a]: done, [b]: later });
    assert.deepEqual(reopened, { [b]: later });
    assert.equal(stateOf(idle, reopened[a], first, now), "inbox");
    assert.equal(stateOf(idle, reopened[b], first, now), "later");
  });

  test("undo restores overwritten and deleted decisions, removing new ones only", () => {
    const before: Items = Object.freeze({ [a]: done, [b]: later });
    const changes: Change[] = [{ key: a, value: later }, { key: b }, { key: c, value: done }];
    const undo = reverse(before, changes);
    const changed = apply(before, changes);
    assert.deepEqual(changed, { [a]: later, [c]: done });
    const concurrent = apply(changed, [{ key: "unrelated", value: later }]);
    assert.deepEqual(apply(concurrent, undo), { ...before, unrelated: later });
    assert.deepEqual(before, { [a]: done, [b]: later });
  });
});

describe("snooze presets", () => {
  // Calendar presets follow the local clock, independent of the machine's time zone.
  const local = (year: number, month: number, day: number, hour: number, minute = 0) =>
    new Date(year, month - 1, day, hour, minute).getTime();

  test("duration presets measure elapsed time even across midnight or a clock change", () => {
    assert.deepEqual(delays, ["hour", "three", "evening", "tomorrow", "monday"]);
    for (const start of [local(2024, 3, 10, 1, 30), local(2024, 12, 31, 23, 59)]) {
      assert.equal(due(start, "hour") - start, 3_600_000);
      assert.equal(due(start, "three") - start, 10_800_000);
    }
  });

  test("evening is 18:00 and tomorrow is 09:00 local with seconds and milliseconds cleared", () => {
    const start = local(2024, 2, 28, 17, 59) + 59_999;
    assert.equal(due(start, "evening"), local(2024, 2, 28, 18));
    assert.equal(due(start, "tomorrow"), local(2024, 2, 29, 9));
    assert.equal(due(local(2024, 12, 31, 23, 45), "tomorrow"), local(2025, 1, 1, 9));
  });

  test("next Monday rolls forward from Sunday, Monday, and the end of the year", () => {
    const monday = local(2024, 12, 30, 9);
    assert.equal(due(local(2024, 12, 29, 23, 59), "monday"), monday);
    assert.equal(due(monday, "monday"), local(2025, 1, 6, 9));
    assert.equal(due(local(2024, 12, 31, 23, 59), "monday"), local(2025, 1, 6, 9));
  });
});

test("undo on another device never overwrites a newer decision", () => {
  const batch = [
    { key: "a", value: done },
    { key: "b", value: later },
  ];
  assert.equal(canUndo({ a: done, b: later, c: done }, batch), true);
  assert.equal(canUndo({ a: later, b: later }, batch), false);
  assert.equal(canUndo({ a: done }, batch), false);
  assert.equal(canUndo({}, [{ key: "a" }]), true);
  assert.equal(canUndo({ a: done }, [{ key: "a" }]), false);
});
