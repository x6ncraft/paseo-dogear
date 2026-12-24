import assert from "node:assert/strict";
import { test } from "node:test";
import { findSvgIconProblem } from "@getpaseo/plugin";
import * as icons from "../client/brand.ts";
import { display, board } from "../shared/board.ts";

test("v1 decisions and legacy per-lane device settings remain valid", () => {
  assert.equal(display.scope, "device");
  assert.equal(board.scope, "host");
  const options = display.schema.parse({ inbox: false, done: true });
  assert.deepEqual(options, { grouping: "byWorkspace", sort: "queued", helpers: false, host: "" });
  for (const grouping of ["byWorkspace", "byProject", "noGrouping"]) {
    assert.equal(display.schema.parse({ grouping }).grouping, grouping);
  }
  assert.deepEqual(board.schema.parse({}), { items: {}, order: [], groupOrder: [] });
  const items = { '["offline","same"]': { prompt: null, error: true, until: 123 } };
  assert.deepEqual(board.schema.parse({ items }), { items, order: [], groupOrder: [] });
  assert.deepEqual(board.schema.parse({ items, order: Object.keys(items) }), {
    items,
    order: Object.keys(items),
    groupOrder: [],
  });
});

test("the two optical sizes retain the orange ear and action clocks inherit the theme", () => {
  for (const { svg } of Object.values(icons)) assert.equal(findSvgIconProblem(svg), null);
  for (const { svg } of [icons.mark, icons.restingMark]) assert.match(svg, /#FE6301/);
  for (const { svg } of [icons.foldedClock, icons.foldedClockTouch]) {
    assert.match(svg, /stroke="currentColor"/);
    assert.match(svg, /fill="none"/);
    assert.doesNotMatch(svg, /#[a-f0-9]{3,8}/i);
    assert.doesNotMatch(svg, /(?:fill|stroke)="(?!currentColor"|none")/);
  }
  assert.match(icons.foldedClock.svg, /stroke-width="1.5"/);
  assert.match(icons.foldedClockTouch.svg, /stroke-width="1.75"/);
});
