import assert from "node:assert/strict";
import { test } from "node:test";
import { Renewals } from "../client/renewals.ts";
import { matchesReceipt, type Receipt } from "../client/undo.ts";
import { familyFor, legacyChanges, planMove, type Move, type Review } from "../shared/cascade.ts";
import { reconcileReminders, visible } from "../shared/order.ts";
import {
  apply,
  pinned,
  reverse,
  stateOf,
  type Decision,
  type Items,
  type Lane,
  type InputKind,
} from "../shared/state.ts";

const now = 12_000;
const iso = (n: number) => new Date(n).toISOString();
const deadline = now + 5000;
const actions: Move[] = ["done", "inbox", deadline + 1];
const idle: Review = {
  status: "idle",
  prompt: null,
  attention: null,
  requiresAttention: false,
  attentionReason: null,
  blocked: false,
  error: false,
};
const finish = {
  ...idle,
  requiresAttention: true,
  attentionReason: "finished",
  attention: iso(now - 10),
};
const done: Decision = {
  origin: "manual",
  until: null,
  prompt: null,
  attention: null,
  error: false,
};
const later = { ...done, until: deadline };
const inherited: Decision = { ...later, origin: "parent" };
const reopened: Decision = { ...done, origin: "reopened", until: 0 };
const renewal: Decision = { ...done, origin: "renewal", until: now - 50, attention: iso(now - 50) };
const ref = (key: string) => ({ key, id: key, hostId: "desk", kind: "agent" as const });
const tree = (ids: string[]) =>
  familyFor(
    new Map(ids.map((id) => [id, ref(id)])),
    new Map(ids.map((id) => [id, "studio"])),
    new Map(ids.slice(1).map((id, i) => [id, ids[i]])),
  );
const pair = tree(["parent", "child"]);
const triple = tree(["parent", "child", "leaf"]);
const root = new Set(["parent"]);

// This truth table deliberately doesn't use the production pin or visibility
// predicates to calculate the expected result.
const parents: [Lane, Decision | undefined, Review][] = [
  ["inbox", undefined, idle],
  ["inbox", done, { ...idle, prompt: iso(now) }],
  ["inbox", renewal, idle],
  ["inbox", reopened, idle],
  ["done", done, idle],
  ["later", later, idle],
  ["running", done, { ...idle, status: "running", blocked: true }],
  ["inbox", done, { ...idle, attentionReason: "permission", blocked: true }],
];
const children: [Decision | undefined, Lane, boolean][] = [
  [undefined, "inbox", false],
  [done, "done", false],
  [{ ...done, origin: "parent" }, "done", false],
  [later, "later", true],
  [inherited, "later", false],
  [{ ...later, until: now }, "inbox", true],
  [{ ...inherited, until: now }, "inbox", false],
  [reopened, "inbox", true],
  [renewal, "inbox", false],
  [{ ...done, origin: undefined }, "done", false],
  [{ ...later, origin: undefined }, "later", true],
];
const events: [Review, Lane?, InputKind?, boolean?][] = [
  [idle],
  [finish, "inbox"],
  [{ ...idle, prompt: iso(now - 2) }, "inbox"],
  [{ ...idle, attentionReason: "error", status: "error", error: true }, "inbox"],
  [{ ...idle, status: "running", blocked: true }, "running"],
  [{ ...idle, blocked: true }, "running", undefined, true],
  [{ ...idle, status: "running", blocked: true }, "inbox", "question"],
  [{ ...idle, blocked: true, attentionReason: "permission" }, "inbox", "permission"],
];

function expectedMark(s: Review, move: Move, direct: boolean): Decision {
  return {
    prompt: s.prompt,
    attention: s.attention,
    error: s.error,
    origin: move === "inbox" ? "reopened" : direct ? "manual" : "parent",
    until: move === "done" ? null : move === "inbox" ? 0 : move,
  };
}

test("8 parent states × 11 child decisions × 8 events × 2 filters × 2 actors × 3 actions", () => {
  let cases = 0;
  for (const [parentLane, parent, p] of parents)
    for (const [child, rest, pin] of children)
      for (const [c, event, input, waiting] of events) {
        const items: Items = {};
        if (parent) items.parent = parent;
        if (child) items.child = child;
        const read = (key: string) => (key === "child" ? c : p);
        const own = event ?? rest;
        assert.equal(stateOf(c, child, c.prompt, now, waiting, input, c.attention), own);
        assert.equal(stateOf(p, parent, p.prompt, now, false, undefined, p.attention), parentLane);
        assert.equal(pinned(child), pin);
        const lanes = reconcileReminders(
          pair,
          new Map([
            ["parent", parentLane],
            ["child", own],
          ]),
          (k) => items[k],
        );
        const closed = parentLane === "done" || parentLane === "later";
        const childLane = own === "later" && !pin && parentLane === "inbox" ? "inbox" : own;
        assert.equal(lanes.get("child"), childLane);

        for (const helpers of [false, true]) {
          const show =
            helpers ||
            !!input ||
            (pin && childLane !== "running") ||
            (childLane === "inbox" && closed);
          assert.equal(visible("parent", pair, lanes, helpers, undefined, parent), true);
          assert.equal(visible("child", pair, lanes, helpers, input, child), show);
          for (const actor of ["parent", "child"])
            for (const target of actions) {
              cases++;
              const edits = planMove(pair, new Set([actor]), target, items, read, now);
              const expected = { ...items };
              const direct = actor === "child";
              if (!read(actor).blocked) {
                if (direct) expected.child = expectedMark(c, target, true);
                else {
                  if (target === "inbox") delete expected.parent;
                  else expected.parent = expectedMark(p, target, true);
                  if (!pin && !c.blocked) {
                    if (target === "inbox") {
                      if (parentLane === "later" && own === "later") delete expected.child;
                    } else if (own !== "done") expected.child = expectedMark(c, target, false);
                  }
                }
              }
              const after = apply(items, edits);
              assert.deepEqual(after, expected);
              assert.equal(new Set(edits.map((e) => e.key)).size, edits.length);
              if (!edits.length) continue;
              const receipt: Receipt = {
                writes: edits,
                changes: reverse(items, edits),
                expires: now + 8000,
                move: target,
                childCount: edits.length - 1,
                witnesses: new Map(edits.map(({ key }) => [ref(key), read(key)])),
              };
              assert.ok(matchesReceipt(receipt, after, (r) => read(r.key), now));
              assert.deepEqual(apply(after, receipt.changes), items);
              for (const { key } of edits) {
                assert.equal(
                  matchesReceipt(
                    receipt,
                    after,
                    (r) => (r.key === key ? { ...read(key), prompt: iso(now + 1) } : read(r.key)),
                    now,
                  ),
                  false,
                );
              }
            }
        }
      }
  assert.equal(cases, 8 * 11 * 8 * 2 * 2 * 3);
});

test("a grandchild is represented by any open ancestor, even across a completed parent", () => {
  const states: Lane[] = ["inbox", "running", "done", "later"];
  for (const a of states)
    for (const b of states)
      for (const c of states) {
        const lanes = new Map([
          ["parent", a],
          ["child", b],
          ["leaf", c],
        ]);
        const closed = (x: Lane) => x === "done" || x === "later";
        const show = (input?: InputKind, mark?: Decision) =>
          visible("leaf", triple, lanes, false, input, mark);
        assert.equal(show(), c === "inbox" && closed(a) && closed(b));
        if (c === "inbox") {
          assert.equal(show("question"), true);
          assert.equal(show(undefined, reopened), true);
          assert.equal(show(undefined, renewal), closed(a) && closed(b));
        }
      }
});

test("the same branch boundaries govern folding, completion, cancellation and backfill", () => {
  const leaf = finish;
  for (const middle of [done, { ...done, origin: undefined }]) {
    const before = { child: middle };
    const read = (k: string) => (k === "leaf" ? leaf : idle);
    const folded = apply(before, planMove(triple, root, deadline, before, read, now));
    assert.deepEqual(folded, {
      parent: later,
      child: middle,
      leaf: { ...inherited, attention: leaf.attention },
    });
    const cancel = planMove(triple, root, "inbox", folded, read, now);
    assert.deepEqual(
      cancel.map((c) => c.key),
      ["parent", "leaf"],
    );
    const thawed = apply(folded, cancel);
    assert.equal(stateOf(leaf, thawed.leaf, null, now), "inbox");
    assert.equal(pinned(thawed.leaf), false);
    assert.deepEqual(legacyChanges(triple, thawed, read, now), []);
    assert.deepEqual(apply(thawed, reverse(folded, cancel)), folded);
  }
  for (const child of [reopened, later, { ...later, until: now - 1 }]) {
    for (const action of actions) {
      const writes = planMove(
        triple,
        root,
        action,
        { parent: later, child, leaf: inherited },
        () => idle,
        now,
      );
      assert.deepEqual(
        writes.map((c) => c.key),
        ["parent"],
      );
    }
  }
  for (const action of actions) {
    const before = { parent: later, child: inherited, leaf: inherited };
    assert.deepEqual(
      planMove(triple, root, action, before, (k) => (k === "leaf" ? undefined : idle), now),
      [],
    );
    assert.deepEqual(
      planMove(
        triple,
        root,
        action,
        before,
        (k) => (k === "child" ? { ...idle, blocked: true } : idle),
        now,
      ).map((c) => c.key),
      ["parent"],
    );
  }
});

test("a later deadline can belong to a grandparent; an archived owner is not a cancellation", () => {
  const raw = new Map<string, Lane>([
    ["parent", "later"],
    ["child", "inbox"],
    ["leaf", "later"],
  ]);
  const marks: Items = { parent: later, child: renewal, leaf: inherited };
  assert.equal(reconcileReminders(triple, raw, (k) => marks[k]).get("leaf"), "later");
  raw.delete("parent");
  assert.equal(reconcileReminders(triple, raw, (k) => marks[k]).get("leaf"), "later");
  assert.equal(reconcileReminders(tree(["leaf"]), raw, (k) => marks[k]).get("leaf"), "later");
});

test("durable replies preserve both pin types, but completion releases either one on reuse", () => {
  for (const original of [later, reopened, done, renewal, inherited]) {
    const queue = new Renewals();
    queue.observe(ref("child"), original, finish, now);
    const child = queue.display("child", original)!;
    assert.equal(child.attention, finish.attention);
    assert.equal(stateOf(idle, child, null, now), "inbox");
    assert.equal(pinned(child), original === later || original === reopened);
    const items = apply(
      { child },
      planMove(pair, new Set(["child"]), "done", { child }, () => idle, now),
    );
    assert.equal(pinned(items.child), false);
    const edits = planMove(
      pair,
      root,
      deadline,
      items,
      (k) => (k === "child" ? finish : idle),
      now,
    );
    assert.deepEqual(apply(items, edits).child, { ...inherited, attention: finish.attention });
  }
});
