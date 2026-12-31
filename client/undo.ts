import type { QueryClient } from "@tanstack/react-query";
import type { AgentRef } from "@getpaseo/plugin/client";
import type { Move, Review } from "../shared/cascade.ts";
import { canUndo, type Change, type Items } from "../shared/state.ts";

export type Witness = Pick<
  Review,
  | "prompt"
  | "attention"
  | "error"
  | "requiresAttention"
  | "attentionReason"
  | "workspace"
  | "parent"
>;
export type Receipt = {
  changes: Change[];
  writes: Change[];
  move: Move;
  childCount: number;
  witnesses: Map<AgentRef, Witness>;
  expires: number;
};

export function matchesReceipt(
  receipt: Receipt,
  items: Items,
  read: (ref: AgentRef) => Review | undefined,
  now: number,
) {
  if (now >= receipt.expires || !canUndo(items, receipt.writes)) return false;
  for (const [ref, before] of receipt.witnesses) {
    const current = read(ref);
    if (
      !current ||
      current.blocked ||
      current.workspace !== before.workspace ||
      current.parent !== before.parent ||
      current.prompt !== before.prompt ||
      current.attention !== before.attention ||
      current.requiresAttention !== before.requiresAttention ||
      current.attentionReason !== before.attentionReason ||
      current.error !== before.error
    )
      return false;
  }
  return true;
}

// A composer popover can unmount immediately after a save. The receipt
// belongs to the installation, and expires even if no sidebar is mounted.
class UndoStore {
  private current: Receipt | null = null;
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.current;

  set(receipt: Receipt | null) {
    clearTimeout(this.timer);
    this.current = receipt;
    if (receipt) {
      this.timer = setTimeout(() => this.set(null), Math.max(0, receipt.expires - Date.now()));
    }
    for (const listener of this.listeners) listener();
  }
}

const stores = new WeakMap<QueryClient, UndoStore>();
export function undoFor(cache: QueryClient) {
  let store = stores.get(cache);
  if (!store) {
    store = new UndoStore();
    stores.set(cache, store);
  }
  return store;
}
