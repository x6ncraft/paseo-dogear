import type { QueryClient } from "@tanstack/react-query";
import {
  apply,
  freshFinish,
  pinned,
  sameDecision,
  type Change,
  type Decision,
  type Items,
} from "../shared/state.ts";

type Ref = { hostId: string; id: string; key: string };
type Snapshot = {
  prompt: string | null;
  attention: string | null;
  requiresAttention: boolean;
  attentionReason: string | null;
  blocked: boolean;
  error: boolean;
};
type Pending = { ref: Ref; before: Decision; value: Decision };
type Values = { items: Items; order: string[]; groupOrder: string[] };
type Ready = {
  values: Values;
  revision: string;
  saving: boolean;
  save(values: Values, revision: string): Promise<boolean>;
};

// One queue per installation. Keep the observed finish through a read, even
// if Paseo clears attention before the host acknowledges the settings write.
export class Renewals {
  private pending = new Map<string, Pending>();
  private writing = false;
  private attempted?: { revision: string; retryAt: number; stalled: boolean };

  get stalled() {
    return this.attempted?.stalled === true;
  }

  retry() {
    if (this.stalled) this.attempted = undefined;
  }

  observe(ref: Ref, mark: Decision | undefined, stamp: Snapshot, now: number) {
    if (!mark || mark.prompt !== stamp.prompt || stamp.blocked || stamp.error) return;
    const finish = freshFinish(stamp, mark, stamp.attention);
    if (finish === undefined) return;
    const old = this.pending.get(ref.key);
    // Never rebase this same notification onto a decision made while saving.
    if (old && old.value.attention === stamp.attention) return;
    this.pending.set(ref.key, {
      ref,
      before: mark,
      value: {
        // Persist the finish without taking ownership of an explicit pin.
        origin: pinned(mark) ? (mark.origin ?? "manual") : "renewal",
        prompt: stamp.prompt,
        until: Math.min(finish, now),
        error: stamp.error,
        attention: stamp.attention,
      },
    });
  }

  display(key: string, mark: Decision | undefined) {
    const item = this.pending.get(key);
    if (!item || !mark) return mark;
    if (sameDecision(mark, item.before)) return item.value;
    // A remote edit can reach us before its read receipt. Mask just this
    // stale notification until the daemon catches up, without saving it.
    if (mark.attention == null && mark.prompt === item.before.prompt)
      return { ...mark, attention: item.value.attention };
    return mark;
  }

  renewing(key: string, mark: Decision | undefined) {
    const pending = this.pending.get(key);
    return pending && sameDecision(mark, pending.before) ? pending.value : undefined;
  }

  async flush(
    settings: Ready,
    read: (ref: Ref) => Snapshot | undefined,
    now: number,
    backfill?: () => Change[],
  ) {
    if (this.writing || settings.saving) return;
    const { values, revision } = settings;
    // Revisions are content hashes. Undo may restore an earlier revision.
    if (this.attempted?.revision !== revision) this.attempted = undefined;
    const changes: Change[] = [];
    for (const [key, item] of this.pending) {
      // A manual edit or a newer prompt takes precedence. Other edits can
      // safely be carried forward in the latest revision of the whole board.
      const mark = values.items[key];
      const current = read(item.ref);
      if (!sameDecision(mark, item.before)) {
        if (
          !mark ||
          mark.attention != null ||
          mark.prompt !== item.before.prompt ||
          (current && current.attention !== item.value.attention)
        )
          this.pending.delete(key);
        continue;
      }
      if (!current || current.blocked || current.error) continue;
      if (current.prompt !== item.value.prompt) {
        this.pending.delete(key);
        continue;
      }
      if (current.attention && current.attention !== item.value.attention) continue;
      changes.push({ key, value: item.value });
    }
    if (this.attempted?.revision === revision && now < this.attempted.retryAt) return;
    // Plan from this revision only. Never queue a migration against stale
    // requests or give separate consumers competing saves for the same board.
    if (backfill) changes.push(...backfill());
    if (!changes.length) return;
    this.writing = true;
    try {
      const ok = await settings.save({ ...values, items: apply(values.items, changes) }, revision);
      // Other surfaces can still be rendering the old revision after success.
      // Retry once on the board clock. Persistent failures use the existing
      // retry action instead of writing forever on every reload.
      const stalled = !ok && this.attempted?.revision === revision;
      this.attempted = { revision, retryAt: ok || stalled ? Infinity : now + 15_000, stalled };
      return ok;
    } finally {
      this.writing = false;
    }
  }
}

const queues = new WeakMap<QueryClient, Renewals>();
export function renewalsFor(cache: QueryClient) {
  let queue = queues.get(cache);
  if (!queue) {
    queue = new Renewals();
    queues.set(cache, queue);
  }
  return queue;
}
