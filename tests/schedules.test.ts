import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { Renewals, renewalsFor } from "../client/renewals.ts";
import { activeSince } from "../shared/activity.ts";
import { board } from "../shared/board.ts";
import { queuedAt, parentKey } from "../shared/order.ts";
import {
  agentKey,
  busy,
  canUndo,
  freshFinish,
  stateOf,
  type Decision,
  type Signal,
} from "../shared/state.ts";

const now = Date.parse("2026-01-10T08:00:00Z");
const iso = (n: number) => new Date(n).toISOString();
const prompt = iso(now - 3 * 86_400_000);
const done: Decision = { prompt, until: null, error: false };
const later = { ...done, until: now + 3_600_000 };
const finished = {
  status: "idle",
  requiresAttention: true,
  attentionReason: "finished",
  backgroundWork: { count: 1, runningCount: 0, heartbeatCount: 1 },
};
const read = { ...finished, requiresAttention: false, attentionReason: null };
const at = now - 1_000;
const stamp = { ...finished, prompt, attention: iso(at), blocked: false, error: false };
const opened = { ...stamp, ...read, attention: null };
const renewed: Decision = { ...done, attention: stamp.attention, until: at, origin: "renewal" };
function ref(id: string, hostId = "desk") {
  return { id, hostId, key: agentKey({ id, hostId }) };
}
const chat = ref("run");
const other = ref("run", "other");
const lane = (a: Signal, mark: Decision, attention?: string | null) =>
  stateOf(a, mark, mark.prompt, now, false, undefined, attention);

test("v1 preserves legacy decisions and accepts read or unread timestamps", () => {
  assert.equal(board.version, 1);
  const items = { a: done, b: { ...later, attention: null }, c: renewed };
  assert.deepEqual(board.schema.parse({ items }).items, items);
  assert.equal(
    board.schema.safeParse({ items: { a: { ...done, attention: now } } }).success,
    false,
  );
});

test("registered heartbeats do not count as running work or block decisions", () => {
  assert.equal(busy(finished), false);
  assert.equal(busy(finished, true), true);
  assert.equal(busy({ ...finished, status: "running" }), true);
  assert.equal(busy({ ...finished, backgroundWork: { count: 2, runningCount: 1 } }), true);
  assert.equal(busy({ ...finished, backgroundWork: { count: 1 } }), true);
  assert.equal(lane(finished, { ...done, attention: stamp.attention }, stamp.attention), "done");
});

test("new completion revives Done and Later once, including a null prompt and legacy records", () => {
  for (const [mark, expected] of [
    [done, "done"],
    [later, "later"],
  ] as const) {
    for (const message of [prompt, null]) {
      for (const attention of [undefined, null, iso(at - 1000)]) {
        const previous = { ...mark, prompt: message, attention };
        assert.equal(lane(finished, previous, stamp.attention), "inbox");
        const acknowledged = { ...previous, attention: stamp.attention };
        assert.equal(lane(finished, acknowledged, stamp.attention), expected);
        assert.equal(lane(read, acknowledged, null), expected);
        assert.equal(lane(finished, acknowledged, iso(at + 86_400_000)), "inbox");
        assert.equal(lane({ ...finished, status: "running" }, acknowledged, iso(now)), "running");
        assert.equal(lane({ ...finished, attentionReason: "permission" }, acknowledged), "inbox");
      }
    }
  }
});

test("missing, stale or non-completion alerts never replace a decision", () => {
  for (const attention of [undefined, null, "", "invalid"]) {
    assert.equal(lane(finished, done, attention), "done");
  }
  assert.equal(lane(read, done, stamp.attention), "done");
  assert.equal(lane({ ...finished, attentionReason: null }, done, stamp.attention), "done");
  assert.equal(lane({ ...finished, requiresAttention: false }, done, stamp.attention), "done");
  assert.equal(lane(finished, { ...done, attention: iso(now) }, stamp.attention), "done");
  assert.equal(
    freshFinish({ ...finished, attentionReason: "error" }, done, stamp.attention),
    undefined,
  );
  assert.equal(freshFinish(finished, undefined, stamp.attention), undefined);
  assert.equal(
    canUndo({ a: renewed }, [{ key: "a", value: { ...renewed, attention: null } }]),
    false,
  );
});

test("a revived chat keeps its completion rank after reading and uses the next run's own clock", () => {
  assert.equal(
    queuedAt(prompt, prompt, later, now, freshFinish(finished, later, stamp.attention)),
    at,
  );
  assert.equal(lane(read, renewed, null), "inbox");
  assert.equal(queuedAt(prompt, prompt, renewed, now), at);
  assert.equal(queuedAt(prompt, prompt, later, now, now + 1_000), now);
  assert.equal(
    activeSince({ prompt, startedAt: iso(now) }, false, undefined, at, prompt, renewed),
    now,
  );
});

test("a scheduled chat without a parent, prompt or prior decision enters by creation time", () => {
  const agent = {
    background: false,
    hostId: chat.hostId,
    parentAgentId: null,
    parentAgent: null,
    workspace: { ...ref("reports"), kind: "workspace" as const },
  };
  assert.equal(parentKey(agent), null);
  assert.equal(stateOf(finished, undefined, null, now), "inbox");
  assert.equal(queuedAt(iso(at), null, undefined, now), at);
  assert.equal(lane(finished, { ...done, prompt: null }, stamp.attention), "inbox");
});

function values() {
  return board.schema.parse({
    items: { [chat.key]: done, [other.key]: later, offline: done },
    order: ["offline", chat.key],
    groupOrder: ["w:reports"],
  });
}
type Values = ReturnType<typeof values>;

test("multiple surfaces coalesce host replies into one revision-checked save without losing offline order", async () => {
  const client = new QueryClient();
  const queue = renewalsFor(client);
  assert.equal(renewalsFor(client), queue);
  assert.notEqual(renewalsFor(new QueryClient()), queue);
  const original = values();
  const writes: Values[] = [];
  const doc = {
    values: original,
    revision: "first",
    saving: false,
    save: async (next: Values, revision: string) => {
      assert.equal(revision, "first");
      writes.push(next);
      return true;
    },
  };
  queue.observe(chat, done, stamp, now);
  queue.observe(other, later, stamp, now);
  assert.deepEqual(queue.display(chat.key, done), renewed);
  await Promise.all([1, 2, 3].map(() => queue.flush(doc, () => opened, now)));
  await queue.flush(doc, () => stamp, now + 60_000);
  assert.deepEqual(writes, [
    {
      ...original,
      items: {
        ...original.items,
        [chat.key]: renewed,
        [other.key]: { ...renewed, origin: "manual" },
      },
    },
  ]);
  assert.deepEqual(original, values());
  await queue.flush({ ...doc, values: writes[0], revision: "second" }, () => opened, now);
  // Undo can restore the exact settings bytes and therefore the same revision.
  queue.observe(chat, done, { ...stamp, attention: iso(now + 1) }, now);
  await queue.flush(doc, () => opened, now);
  assert.equal(writes.length, 2);
  assert.equal(writes[1].items[chat.key].until, now);
});

test("reload and retry keep the observed finish, but a concurrent edit or new prompt wins", async () => {
  const queue = new Renewals();
  const original = values();
  let attempts = 0;
  const doc = {
    values: original,
    revision: "first",
    saving: false,
    save: async () => {
      attempts++;
      return false;
    },
  };
  queue.observe(chat, done, stamp, now);
  await queue.flush({ ...doc, saving: true }, () => stamp, now);
  await queue.flush(doc, () => undefined, now);
  await queue.flush(doc, () => ({ ...stamp, blocked: true }), now);
  assert.equal(attempts, 0);
  await queue.flush(doc, () => stamp, now);
  await queue.flush(doc, () => opened, now + 1);
  assert.equal(attempts, 1);
  assert.deepEqual(queue.display(chat.key, done), renewed);
  await queue.flush(doc, () => opened, now + 15_001);
  assert.equal(attempts, 2);
  const manual = { ...later, attention: null };
  const changed = { ...original, items: { ...original.items, [chat.key]: manual } };
  await queue.flush({ ...doc, values: changed, revision: "next" }, () => opened, now);
  assert.deepEqual(queue.display(chat.key, manual), manual);
  assert.equal(queue.display(chat.key, done), done);
  queue.observe(chat, done, stamp, now);
  await queue.flush(doc, () => ({ ...opened, prompt: iso(now) }), now);
  assert.equal(queue.display(chat.key, done), done);
  assert.equal(attempts, 2);
});

test("a new prompt, a blocked chat or a replayed notification never triggers renewal", async () => {
  const queue = new Renewals();
  const ack = { ...done, attention: stamp.attention };
  queue.observe(chat, undefined, stamp, now);
  queue.observe(chat, ack, stamp, now);
  queue.observe(chat, done, opened, now);
  queue.observe(chat, done, { ...stamp, prompt: iso(now) }, now);
  queue.observe(chat, done, { ...stamp, blocked: true }, now);
  queue.observe(chat, done, { ...stamp, error: true }, now);
  assert.equal(queue.display(chat.key, done), done);
  await queue.flush(
    {
      values: values(),
      revision: "first",
      saving: false,
      save: async () => assert.fail("unexpected settings write"),
    },
    () => stamp,
    now,
  );
});

test("a late read receipt cannot reapply a finish over a concurrent snooze", async () => {
  const queue = new Renewals();
  const manual = { ...later, attention: null };
  const updated = values();
  updated.items[chat.key] = manual;
  const doc = {
    values: updated,
    revision: "remote",
    saving: false,
    save: async () => assert.fail("overwrote the manual decision"),
  };
  queue.observe(chat, done, stamp, now);
  queue.observe(chat, manual, stamp, now);
  await queue.flush(doc, () => stamp, now);
  assert.equal(lane(finished, queue.display(chat.key, manual)!, stamp.attention), "later");
  await queue.flush(doc, () => opened, now);
  assert.equal(queue.display(chat.key, manual), manual);
  const tomorrow = { ...stamp, attention: iso(at + 86_400_000) };
  queue.observe(chat, manual, tomorrow, now + 86_400_000);
  assert.equal(queue.display(chat.key, manual)?.until, at + 86_400_000);
});

test("a persistent write failure stops automatic retries until the user retries", async () => {
  const queue = new Renewals();
  queue.observe(chat, done, stamp, now);
  let calls = 0;
  const doc = {
    values: values(),
    revision: "unchanged",
    saving: false,
    save: async () => ++calls > 2,
  };
  for (const elapsed of [0, 10, 15_001, 30_000, 90_000]) {
    await queue.flush(doc, () => opened, now + elapsed);
  }
  assert.equal(calls, 2);
  assert.ok(queue.stalled);
  queue.retry();
  assert.equal(await queue.flush(doc, () => opened, now + 90_001), true);
  assert.equal(calls, 3);
  assert.equal(queue.stalled, false);
});
