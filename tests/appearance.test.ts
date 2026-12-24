import assert from "node:assert/strict";
import { test } from "node:test";
import { findSvgIconProblem } from "@getpaseo/plugin";
import { mark, restingMark, foldedClock, receipt, restingReceipt } from "../client/brand.ts";
import { workspaceVisibility, board } from "../shared/board.ts";
import { lanes } from "../shared/state.ts";

test("each tab starts with empty workspaces hidden on this device", () => {
  assert.equal(workspaceVisibility.scope, "device");
  assert.equal(board.scope, "host");
  const options = workspaceVisibility.schema.parse({ inbox: false });
  for (const lane of lanes) assert.equal(options[lane], lane !== "inbox");
  assert.equal(workspaceVisibility.schema.parse({}).inbox, true);
  assert.deepEqual(board.schema.parse({}), { items: {} });
});

test("the logo keeps its color while controls and undo follow the theme", () => {
  for (const { svg } of [mark, restingMark, foldedClock, receipt, restingReceipt]) {
    assert.equal(findSvgIconProblem(svg), null);
  }
  for (const { svg } of [mark, restingMark]) assert.match(svg, /#FF7218/i);
  for (const { svg } of [foldedClock, receipt, restingReceipt]) {
    assert.match(svg, /currentColor/);
    assert.doesNotMatch(svg, /#[a-f0-9]{3,8}/i);
  }
});
