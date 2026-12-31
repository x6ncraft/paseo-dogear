import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { board } from "../shared/board.ts";
import { familyFor, legacyChanges, planMove, type Review } from "../shared/cascade.ts";
import { queuedAt, visible } from "../shared/order.ts";
import { apply, reverse, stateOf, type Decision, type Items } from "../shared/state.ts";
import { Renewals } from "../client/renewals.ts";
import { matchesReceipt, undoFor, type Receipt } from "../client/undo.ts";

const now = Date.parse("2026-02-12T11:00:00Z");
const later = now + 3600000;
const iso = (offset: number) => new Date(now + offset).toISOString();
const idle: Review = {
  status: "idle",
  prompt: null,
  attention: null,
  error: false,
  blocked: false,
  requiresAttention: false,
  attentionReason: null,
};
const finished = {
  ...idle,
  attention: iso(-500),
  requiresAttention: true,
  attentionReason: "finished",
};
const old: Decision = { prompt: null, until: null, error: false };
const done: Decision = { ...old, attention: null, origin: "manual" };
const linked: Decision = { ...done, origin: "parent" };
const ref = (id: string, hostId = "host") => ({ kind: "agent" as const, id, key: id, hostId });
const tree = (parents: Record<string, string>) => {
  const keys = [...new Set([...Object.keys(parents), ...Object.values(parents)])];
  return familyFor(
    new Map(keys.map((id) => [id, ref(id)])),
    new Map(keys.map((id) => [id, "alpha"])),
    new Map(Object.entries(parents)),
  );
};
const family = tree({ helper: "root", leaf: "helper" });
const roots = new Set(["root"]);
const read = (key: string) => (key === "helper" ? finished : idle);

test("legacy v1 values round-trip and new origins remain distinct", () => {
  const items: Items = { old };
  for (const origin of ["manual", "parent", "reopened", "renewal"] as const)
    items[origin] = { ...old, origin };
  assert.equal(board.version, 1);
  assert.deepEqual(board.schema.parse({ items }).items, items);
  assert.equal(
    board.schema.safeParse({ items: { bad: { ...old, origin: "unknown" } } }).success,
    false,
  );
});

test("walk only live local edges, including in malformed cycles and nested selections", () => {
  const edges = {
    helper: "root",
    leaf: "helper",
    root: "leaf",
    remote: "root",
    other: "root",
    back: "other",
    missing: "ghost",
    isolated: "background",
  };
  const keys = Object.keys(edges);
  const graph = familyFor(
    new Map(keys.map((k) => [k, ref(k, k === "remote" ? "other" : "host")])),
    new Map([...keys, "background"].map((k) => [k, k === "other" ? "beta" : "alpha"])),
    new Map(Object.entries(edges)),
  );
  const writes = planMove(graph, new Set(["root", "leaf"]), "done", {}, () => idle, now);
  assert.deepEqual(writes.map((c) => c.key).sort(), ["helper", "leaf", "root"]);
  assert.deepEqual(apply({}, writes), { root: done, helper: linked, leaf: done });
});

test("explicit actions capture distinct child requests and unread alerts, including a nudge", () => {
  const helper = { ...finished, prompt: iso(-2000) };
  for (const target of ["done", later] as const) {
    const writes = planMove(
      family,
      roots,
      target,
      {},
      (k) => (k === "helper" ? helper : idle),
      now,
    );
    const items = apply({}, writes);
    assert.equal(writes.length, 3);
    assert.deepEqual(items.helper, {
      ...linked,
      until: items.root.until,
      prompt: helper.prompt,
      attention: helper.attention,
    });
    assert.equal(
      stateOf(helper, items.helper, helper.prompt, now, false, undefined, helper.attention),
      target === "done" ? "done" : "later",
    );
    assert.equal(stateOf(idle, items.helper, iso(1), now), "inbox");
    assert.equal(
      stateOf(finished, items.helper, helper.prompt, now, false, undefined, iso(1)),
      "inbox",
    );
    assert.deepEqual(apply(items, reverse({}, writes)), {});
  }
});

test("only independent reminders and explicit reopens stop a branch", () => {
  const pins: Decision[] = [
    { ...done, until: later },
    { ...done, until: now },
    { ...old, until: later },
    { ...linked, until: 0, origin: "reopened" },
  ];
  for (const helper of pins) {
    for (const target of [later, "done"] as const) {
      assert.deepEqual(
        planMove(family, roots, target, { helper }, read, now).map((c) => c.key),
        ["root"],
      );
    }
  }
  for (const helper of [
    linked,
    done,
    { ...linked, prompt: iso(-50) },
    { ...linked, until: now, origin: "renewal" as const },
  ]) {
    assert.deepEqual(planMove(family, roots, "done", { helper }, read, now), [
      { key: "root", value: done },
      { key: "helper", value: { ...linked, attention: finished.attention } },
      { key: "leaf", value: linked },
    ]);
  }
});

test("completed helpers keep Done but do not shelter open grandchildren", () => {
  for (const target of [later, "done"] as const) {
    const writes = planMove(family, roots, target, { helper: done }, () => idle, now);
    assert.deepEqual(
      writes.map((c) => c.key),
      ["root", "leaf"],
    );
    const next = apply({ helper: done }, writes);
    assert.equal(next.helper, done);
    assert.equal(next.leaf.until, next.root.until);
  }
});

test("parent reminders can be rescheduled and then completed", () => {
  let items: Items = {};
  for (const target of [later, later + 1000, "done"] as const) {
    items = apply(items, planMove(family, roots, target, items, read, now));
    assert.equal(items.root.until, target === "done" ? null : target);
    for (const child of [items.helper, items.leaf]) {
      assert.equal(child.until, items.root.until);
      assert.equal(child.origin, "parent");
    }
  }
});

test("reopening only a child preserves queue rank and protects its subtree", () => {
  const items = { root: done, helper: linked, leaf: linked };
  assert.deepEqual(planMove(family, roots, "inbox", items, read, now), [{ key: "root" }]);
  const opened = apply(items, planMove(family, new Set(["helper"]), "inbox", items, read, now));
  assert.deepEqual(opened.helper, {
    ...linked,
    origin: "reopened",
    attention: finished.attention,
    until: 0,
  });
  assert.equal(opened.leaf, linked);
  assert.equal(queuedAt(iso(-123), null, opened.helper, now), now - 123);
  assert.equal(stateOf(idle, opened.helper, null, now), "inbox");
  assert.deepEqual(
    planMove(family, roots, later, opened, read, now).map((c) => c.key),
    ["root"],
  );
});

test("no write through an unavailable, running, waiting or blocked child", () => {
  for (const helper of [
    undefined,
    { ...idle, status: "running", blocked: true },
    { ...idle, blocked: true },
    { ...idle, blocked: true, attentionReason: "permission" },
  ]) {
    const current = (key: string) => (key === "helper" ? helper : idle);
    for (const target of [later, "done"] as const)
      assert.deepEqual(
        planMove(family, roots, target, {}, current, now).map((c) => c.key),
        helper ? ["root"] : [],
      );
    assert.deepEqual(legacyChanges(family, { root: old }, current, now), []);
  }
  assert.deepEqual(
    planMove(family, roots, "done", {}, () => undefined, now),
    [],
  );
});

test("only a verified legacy parent with an unclaimed promptless helper is sealed", () => {
  const items = { root: { ...old, prompt: iso(-9000), attention: iso(-5000), until: later } };
  const current = (key: string) =>
    key === "root" ? { ...idle, prompt: items.root.prompt } : read(key);
  const writes = legacyChanges(family, items, current, now);
  const saved = apply(items, writes);
  assert.deepEqual(saved, {
    root: { ...items.root, origin: "manual" },
    helper: { ...linked, until: later, attention: finished.attention },
    leaf: { ...linked, until: later },
  });
  assert.deepEqual(legacyChanges(tree({ another: "root" }), saved, current, now), []);
  assert.deepEqual(
    legacyChanges(family, items, (k) => (k === "leaf" ? undefined : current(k)), now),
    [],
  );
  assert.deepEqual(
    legacyChanges(
      family,
      items,
      (k) => (k === "helper" ? { ...idle, prompt: iso(-200) } : current(k)),
      now,
    ),
    [],
  );
  assert.deepEqual(legacyChanges(family, { ...items, helper: done }, current, now), []);
  assert.deepEqual(
    legacyChanges(family, { root: old }, (k) => (k === "root" ? finished : idle), now),
    [],
  );
  assert.deepEqual(legacyChanges(family, { root: { ...old, until: now } }, read, now), []);
  assert.deepEqual(legacyChanges(family, {}, read, now), []);
});

test("nested legacy decisions govern only their own open branches", () => {
  const graph = tree({ helper: "root", sibling: "root", leaf: "helper" });
  const items = { root: old, helper: { ...old, until: later } };
  const writes = legacyChanges(graph, items, () => idle, now);
  assert.equal(writes.length, 4);
  const next = apply(items, writes);
  assert.equal(next.sibling.until, null);
  assert.equal(next.leaf.until, later);
});

test("a visible ancestor represents unpinned work, including unmarked children", () => {
  const lanes = new Map<string, "inbox" | "done">([
    ["helper", "inbox"],
    ["root", "inbox"],
  ]);
  const shown = (mark?: Decision) => visible("helper", family, lanes, false, undefined, mark);
  assert.ok(shown({ ...linked, origin: "reopened", until: 0 }));
  assert.ok(shown({ ...done, until: now }));
  assert.equal(shown({ ...linked, origin: "renewal", until: now }), false);
  assert.equal(shown(), false);
  lanes.set("root", "done");
  assert.ok(shown());
  assert.ok(shown({ ...linked, origin: "renewal", until: now }));
});

test("one revision covers migration and renewals, preserving unrelated host order and decisions", async () => {
  const queue = new Renewals();
  const values = {
    items: { root: old, other: old, offline: old },
    order: ["offline"],
    groupOrder: ["w:offline"],
  };
  const saves: unknown[] = [];
  const settings = {
    values,
    saving: false,
    revision: "a",
    async save(value: unknown, rev: string) {
      assert.equal(rev, "a");
      saves.push(value);
      return true;
    },
  };
  queue.observe(ref("other"), old, finished, now);
  const flush = () =>
    queue.flush(
      settings,
      () => finished,
      now,
      () => legacyChanges(family, values.items, read, now),
    );
  await Promise.all([flush(), flush(), flush()]);
  await flush();
  assert.deepEqual(saves, [
    {
      ...values,
      items: {
        offline: old,
        other: { ...old, origin: "renewal", until: now - 500, attention: finished.attention },
        root: { ...old, origin: "manual" },
        helper: { ...linked, attention: finished.attention },
        leaf: linked,
      },
    },
  ]);
});

test("Undo checks the write set, request witnesses, unresolved renewal and expiry as a unit", () => {
  const writes = planMove(family, roots, "done", {}, read, now);
  const saved = apply({}, writes);
  const receipt: Receipt = {
    move: "done",
    writes,
    changes: reverse({}, writes),
    childCount: 2,
    expires: now + 8000,
    witnesses: new Map(writes.map(({ key }) => [ref(key), read(key)])),
  };
  const valid = (leaf: Review | undefined, items = saved, time = now) =>
    matchesReceipt(receipt, items, (r) => (r.id === "leaf" ? leaf : read(r.id)), time);
  assert.ok(valid(idle, { ...saved, unrelated: old }));
  assert.equal(valid(idle, { ...saved, leaf: done }), false);
  assert.equal(valid(idle, saved, now + 8000), false);
  for (const changed of [
    undefined,
    finished,
    { ...idle, blocked: true },
    { ...idle, error: true },
    { ...idle, prompt: iso(1) },
    { ...idle, workspace: "moved" },
    { ...idle, parent: "different" },
  ])
    assert.equal(valid(changed), false);
  const pending = new Renewals();
  pending.observe(ref("leaf"), saved.leaf, finished, now);
  assert.ok(pending.renewing("leaf", saved.leaf));
  assert.equal(valid(pending.renewing("leaf", saved.leaf) ? undefined : idle), false);
});

test("a receipt survives popover unmount and stays isolated to one client", () => {
  const cache = new QueryClient(),
    pill = undoFor(cache);
  const receipt: Receipt = {
    move: "done",
    changes: [],
    writes: [],
    witnesses: new Map(),
    expires: Date.now() + 8000,
    childCount: 0,
  };
  let updates = 0;
  const off = pill.subscribe(() => updates++);
  pill.set(receipt);
  off();
  assert.equal(undoFor(cache).snapshot(), receipt);
  assert.equal(undoFor(new QueryClient()).snapshot(), null);
  undoFor(cache).set(null);
  assert.equal(updates, 1);
  assert.equal(pill.snapshot(), null);
});
