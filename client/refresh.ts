import type { PluginHostSummary } from "@getpaseo/plugin/client";
import type { QueryClient } from "@tanstack/react-query";

// A filtered host has just one row, even offline. Keep the clear action
// available if the saved host is no longer in the device's host list.
export function hostNotices(hosts: readonly PluginHostSummary[], filter: string) {
  if (filter) {
    const host = hosts.find((h) => h.serverId === filter);
    return [
      { serverId: filter, label: host?.label ?? filter, offline: !!host && host.status !== "online" },
    ];
  }
  return hosts
    .filter((h) => h.status !== "online")
    .map(({ serverId, label }) => ({ serverId, label, offline: true }));
}

export const requestKey = (host: string) => ["dogear", "requests", host] as const;

// Read at press time. React may not have received the invalidation notification yet.
export function verified<T>(cache: QueryClient, host: string, online: boolean) {
  const state = cache.getQueryState<T>(requestKey(host));
  if (!online || !state) return { reason: "check" } as const;
  if (state.fetchStatus !== "idle") return { reason: "wait" } as const;
  if (state.status !== "success" || state.isInvalidated) return { reason: "check" } as const;
  return { data: state.data } as const;
}

function refresh(cache: QueryClient, host: string, disconnected = false) {
  const match = { queryKey: requestKey(host), exact: true };
  // Invalidation alone can reuse an in-flight first fetch, even if it predates
  // the permission event. Cancel it first, retaining the last complete snapshot.
  void cache.cancelQueries(match);
  void cache.invalidateQueries({ ...match, refetchType: disconnected ? "none" : "active" });
}

type Watch = {
  users: number;
  signature: string;
  unsubscribe: () => void;
};

// A sidebar, its badge and composer popovers share a client within one installation.
const clients = new WeakMap<QueryClient, Map<string, Watch>>();

export function watchRequests(
  cache: QueryClient,
  host: string,
  signature: string,
  subscribe: (notify: () => void) => () => void,
) {
  const hosts = clients.get(cache) ?? new Map<string, Watch>();
  clients.set(cache, hosts);
  let entry = hosts.get(host);
  if (!entry) {
    const unsubscribe = subscribe(() => {
      if (entry && hosts.get(host) === entry) refresh(cache, host);
    });
    entry = { users: 0, signature, unsubscribe };
    hosts.set(host, entry);
  }
  const watch = entry;
  watch.users++;
  function update(next: string) {
    if (watch.signature === next) return;
    watch.signature = next;
    refresh(cache, host);
  }
  update(signature);
  return {
    update,
    release() {
      if (--watch.users) return;
      hosts.delete(host);
      watch.unsubscribe();
      // A reconnect inside staleTime must still verify events missed offline.
      refresh(cache, host, true);
    },
  };
}
