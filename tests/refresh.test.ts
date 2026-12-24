import test from "node:test";
import assert from "node:assert/strict";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { requestKey, verified, watchRequests } from "../client/refresh.ts";

const host = "desk";
const queryKey = requestKey(host);
const snapshot = { chat: { prompt: "2026-01-01T12:00:00Z" } };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

test("a cached snapshot survives failure and retry but is never writable until verified", async () => {
  const cache = new QueryClient();
  const check = () => verified(cache, host, true);
  assert.equal(check().reason, "check");
  cache.setQueryData(queryKey, snapshot);
  assert.equal(check().data, snapshot);
  assert.equal(verified(cache, host, false).reason, "check");
  await cache.invalidateQueries({ queryKey, refetchType: "none" });
  assert.equal(check().reason, "check");

  await assert.rejects(
    cache.fetchQuery({
      queryKey,
      queryFn: async () => {
        throw new Error("Disconnected");
      },
    }),
    /Disconnected/,
  );
  assert.equal(cache.getQueryData(queryKey), snapshot);
  assert.equal(check().reason, "check");
  const retry = deferred<typeof snapshot>();
  const pending = cache.fetchQuery({ queryKey, queryFn: () => retry.promise });
  assert.equal(cache.getQueryData(queryKey), snapshot);
  assert.equal(check().reason, "wait");
  retry.resolve(snapshot);
  await pending;
  assert.equal(check().data, snapshot);
  cache.clear();
});

test("a permission event supersedes a first read even when the transport ignores abort", async () => {
  const cache = new QueryClient();
  const first = deferred<string>();
  const latest = deferred<string>();
  let count = 0;
  const observer = new QueryObserver(cache, {
    queryKey,
    queryFn: () => (++count === 1 ? first.promise : latest.promise),
    retry: false,
  });
  const stop = observer.subscribe(() => {});
  let notify!: () => void;
  const watch = watchRequests(cache, host, "idle", (onEvent) => {
    notify = onEvent;
    return () => {};
  });
  notify();
  assert.equal(count, 2);
  assert.equal(verified(cache, host, true).reason, "wait");
  latest.resolve("awaiting approval");
  await observer.refetch({ cancelRefetch: false });
  first.resolve("idle");
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(verified(cache, host, true).data, "awaiting approval");
  stop();
  watch.release();
  cache.clear();
});

test("three surfaces share events and refresh once per change, isolated by client and host", async () => {
  const cache = new QueryClient();
  const other = new QueryClient();
  const second = requestKey("laptop");
  cache.setQueryData(second, snapshot);
  cache.setQueryData(queryKey, snapshot);
  let reads = 0;
  const observer = new QueryObserver(cache, {
    queryKey,
    queryFn: async () => {
      reads++;
      return snapshot;
    },
    staleTime: Infinity,
  });
  const stop = observer.subscribe(() => {});
  const listeners = new Set<() => void>();
  function subscribe(notify: () => void) {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }
  const surfaces = Array.from({ length: 3 }, () => watchRequests(cache, host, "v1", subscribe));
  assert.equal(listeners.size, 1);
  const separate = watchRequests(other, host, "v1", subscribe);
  assert.equal(listeners.size, 2);
  separate.release();
  const [notify] = listeners;

  for (const version of ["v2", "v1"]) {
    const before = reads;
    for (const surface of surfaces) surface.update(version);
    assert.equal(reads, before + 1);
    assert.equal(verified(cache, host, true).reason, "wait");
    assert.equal(cache.getQueryData(queryKey), snapshot);
    await observer.refetch({ cancelRefetch: false });
  }
  surfaces[0].release();
  surfaces[1].release();
  notify();
  assert.equal(reads, 3);
  assert.equal(verified(cache, "laptop", true).data, snapshot);
  await observer.refetch({ cancelRefetch: false });
  assert.equal(verified(cache, host, true).data, snapshot);

  surfaces[2].release();
  assert.equal(listeners.size, 0);
  assert.equal(verified(cache, host, true).reason, "check");
  assert.equal(cache.getQueryData(queryKey), snapshot);
  notify(); // A late callback from the disconnected host.
  assert.equal(reads, 3);
  stop();
  cache.clear();
  other.clear();
});
