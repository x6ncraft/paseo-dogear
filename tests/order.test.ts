import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareChats,
  freezeOrder,
  groupKey,
  manualGroups,
  queuedAt,
  reorder,
  visible as isVisible,
  parentKey,
} from "../shared/order.ts";
import { familyFor } from "../shared/cascade.ts";
import { agentKey, type InputKind, type Lane } from "../shared/state.ts";
function ref(id: string, hostId = "home") {
  return { id, hostId, key: agentKey({ id, hostId }), kind: "agent" as const };
}
const workspace = { ...ref("studio"), kind: "workspace" as const };
const child = {
  background: false,
  hostId: "home",
  workspace,
  parentAgent: ref("parent"),
  parentAgentId: "parent",
};
const parents = new Map([[child.parentAgent.key, workspace.key]]);
function visible(
  a: Parameters<typeof parentKey>[0],
  spaces: Map<string, string>,
  helpers: boolean,
  input?: InputKind,
) {
  const parent = parentKey(a)!;
  const key = "child";
  const refs = new Map([
    [key, ref(key)],
    [parent, a.parentAgent ?? child.parentAgent],
  ]);
  const family = familyFor(
    refs,
    new Map([...spaces, [key, a.workspace.key]]),
    new Map([[key, parent]]),
  );
  const lanes = new Map<string, Lane>([[parent, "inbox"]]);
  if (!a.background) lanes.set(key, "inbox");
  return isVisible(key, family, lanes, helpers, input, undefined);
}
test("only a live parent on the same host and workspace hides a child", () => {
  assert.equal(visible(child, parents, false), false);
  assert.equal(visible({ ...child, parentAgent: null }, parents, false), false);
  assert.equal(visible(child, parents, true), true);
  assert.equal(visible({ ...child, background: true }, parents, true), false);
});
test("same-workspace children surface for input, but background helpers stay hidden", () => {
  for (const input of ["question", "permission"] as const) {
    assert.equal(visible(child, parents, false, input), true);
    assert.equal(visible({ ...child, background: true }, parents, false, input), false);
  }
  assert.equal(visible(child, parents, false), false);
});
test("a child launched into a different workspace or on another host remains visible", () => {
  assert.ok(visible(child, new Map([[child.parentAgent.key, "another"]]), false));
  const remote = ref("parent", "other");
  assert.ok(
    visible({ ...child, parentAgent: remote }, new Map([[remote.key, workspace.key]]), false),
  );
});
test("an archived or absent parent never hides its child", () => {
  assert.ok(visible(child, new Map(), false));
  assert.ok(visible({ ...child, parentAgent: null }, new Map(), false));
});
const iso = (ms: number) => new Date(ms).toISOString();
test("queue entry is the prompt or the expired snooze for this turn", () => {
  const mark = { prompt: iso(30), until: 60, error: false };
  assert.equal(queuedAt(iso(1), null, undefined, 70), 1);
  assert.equal(queuedAt(iso(1), mark.prompt, mark, 59), 30);
  assert.equal(queuedAt(iso(1), mark.prompt, mark, 60), 60);
  assert.equal(queuedAt(iso(1), iso(44), mark, 61), 44);
  assert.equal(queuedAt(iso(1), undefined, mark, 61), 1);
});
function chat(
  id: string,
  entered: number,
  activity: number,
  deadline: number,
  attentionReason: "permission" | "error" | null = null,
) {
  return {
    ref: ref(id),
    createdAt: iso(1),
    status: "idle" as const,
    attentionReason,
    entered,
    lastActivityAt: iso(activity),
    deadline,
  };
}
const a = chat("a", 10, 90, 50),
  b = chat("b", 20, 10, 40),
  c = chat("c", 30, 80, 100);
const urgent = chat("approve", 1, 1, 0, "permission"),
  broken = chat("broken", 2, 2, 0, "error");
const ranks = new Map([
  [a.ref.key, 0],
  [c.ref.key, 1],
]);
const compare = (sort: "queued" | "recent" | "manual", later = false) =>
  compareChats<typeof a>(
    sort,
    ranks,
    later,
    (x) => x.deadline,
    (x) => x.entered,
  );
test("an already-read request takes priority in both automatic orders only", () => {
  for (const sort of ["queued", "recent", "manual"] as const) {
    const byInput = compareChats<typeof a>(
      sort,
      new Map([
        [a.ref.key, 0],
        [b.ref.key, 1],
      ]),
      false,
      (x) => x.deadline,
      (x) => x.entered,
      (x) => (x === b ? "question" : undefined),
    );
    const first = [a, b].sort(byInput)[0];
    assert.equal(first, sort === "manual" ? a : b);
  }
});
test("read and rename cannot change queue order, recent uses activity, both prioritize urgent work", () => {
  const initial = [a, b, c, urgent, broken];
  assert.deepEqual([...initial].sort(compare("queued")), [broken, urgent, c, b, a]);
  const changed = { ...b, lastActivityAt: iso(450), title: "renamed", updatedAt: iso(450) };
  assert.deepEqual([changed, a, c].sort(compare("queued")), [c, changed, a]);
  assert.deepEqual([changed, a, c, urgent, broken].sort(compare("recent")), [
    broken,
    urgent,
    changed,
    a,
    c,
  ]);
  for (const sort of ["recent", "queued"] as const)
    assert.deepEqual([a, b, c].sort(compare(sort, true)), [b, a, c]);
});
test("manual mode puts new arrivals first, including in Later", () => {
  for (const later of [true, false])
    assert.deepEqual([c, b, a].sort(compare("manual", later)), [b, a, c]);
});
test("reorder preserves other project slots, hidden rows, offline hosts and inactive lanes", () => {
  const saved = ["a", "other", "offline", "b", "hidden", "done"];
  const all = ["new", "a", "other", "b"];
  const group = ["new", "a", "b"];
  assert.deepEqual(reorder(saved, all, group, 2, 0), [
    "b",
    "new",
    "other",
    "offline",
    "a",
    "hidden",
    "done",
  ]);
  assert.deepEqual(reorder([], all, group, 0, 2), ["a", "b", "other", "new"]);
  assert.deepEqual(reorder(saved, all, group, 1, 2), [
    "new",
    "b",
    "other",
    "offline",
    "a",
    "hidden",
    "done",
  ]);
  assert.equal(reorder(saved, all, group, 0, -1), saved);
  assert.equal(reorder(saved, all, group, 1, 1), saved);
  assert.deepEqual(reorder(saved, all, all, 2, 0), [
    "other",
    "new",
    "a",
    "offline",
    "b",
    "hidden",
    "done",
  ]);
});

test("workspace, project and unassigned group ranks stay independent", () => {
  const w = groupKey("byWorkspace", "shared", "shared");
  const p = groupKey("byProject", "shared", "shared");
  const none = groupKey("byProject", "other", "");
  assert.deepEqual([w, p, none], ["w:shared", "p:shared", "p:"]);
  const saved = [p, w, "w:offline", none, "w:b"];
  assert.deepEqual(reorder(saved, [p, none], [p, none], 1, 0), [none, w, "w:offline", p, "w:b"]);
  assert.deepEqual(manualGroups(["w:b", "w:new", w, "w:next"], saved), [
    "w:new",
    "w:next",
    w,
    "w:b",
  ]);
  assert.deepEqual(manualGroups([none, p], saved), [p, none]);
});

test("first move freezes the visible automatic order over previous manual ranks", () => {
  const previous = ["b", "other2", "offline", "other1", "a"];
  const visible = ["a", "other1", "new", "other2", "b"];
  assert.deepEqual(freezeOrder(previous, visible), [
    "a",
    "other1",
    "new",
    "offline",
    "other2",
    "b",
  ]);
  assert.deepEqual(reorder(previous, visible, ["a", "new", "b"], 0, 2), [
    "new",
    "other1",
    "b",
    "offline",
    "other2",
    "a",
  ]);
  assert.deepEqual(freezeOrder(["w:b", "p:y", "w:a", "w:away"], ["w:a", "w:b"]), [
    "w:a",
    "p:y",
    "w:b",
    "w:away",
  ]);
  assert.equal(reorder(previous, visible, visible, -1, 2), previous);
});
