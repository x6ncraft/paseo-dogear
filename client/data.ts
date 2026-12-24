import {
  getPaseoClient,
  useAgents,
  useHosts,
  useSettings,
  type AgentRef,
} from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { useQueries } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { board } from "../shared/board";
import {
  agentKey,
  apply,
  canUndo,
  busy,
  isError,
  reverse,
  stateOf,
  type Change,
  type Items,
  type Lane,
} from "../shared/state";
import { useWords } from "./i18n";

export type Agent = PluginAgentSnapshot;
export const visible = (a: Agent, children = false) =>
  !a.background && (children || (!a.parentAgent && !a.parentAgentId));
export const urgent = (a: Agent) => a.attentionReason === "permission" || isError(a);
export { agentKey };

// UI snapshots lack lastUserMessageAt. Keep just that timestamp and actionable flags in the cache.
// Never read the transcript or compare a read-dependent update timestamp with a decision.
async function readStamps(host: string, signal: AbortSignal) {
  const api = getPaseoClient(host);
  const stamps: Record<string, { prompt: string | null; error: boolean; blocked: boolean }> = {};
  let cursor: string | undefined;
  const seen = new Set<string>();
  do {
    const res = await api.agents.list({
      signal,
      page: { limit: 200, ...(cursor ? { cursor } : {}) },
      sort: [{ key: "created_at", direction: "desc" }],
    });
    for (const { agent } of res.entries) {
      if (agent.archivedAt) continue;
      stamps[agent.id] = {
        prompt: agent.lastUserMessageAt ?? null,
        error: agent.status === "error" || agent.attentionReason === "error",
        blocked:
          agent.status === "running" ||
          agent.status === "initializing" ||
          agent.attentionReason === "permission" ||
          !!agent.pendingPermissions?.length,
      };
    }
    cursor = res.pageInfo.hasMore ? (res.pageInfo.nextCursor ?? undefined) : undefined;
    if (cursor && seen.has(cursor)) throw new Error("Repeated cursor");
    if (cursor) seen.add(cursor);
  } while (cursor);
  return stamps;
}
const empty: Items = {};
export type Move = "done" | "inbox" | number;
type Undo = { changes: Change[]; writes: Change[]; move: Move; expires: number };
export function useBoard() {
  const t = useWords();
  const settings = useSettings(board);
  const toast = useToast();
  const hosts = useHosts();
  const online = hosts.filter((h) => h.status === "online");
  const items = settings.status === "ready" ? settings.values.items : empty;
  const [now, setNow] = useState(Date.now);
  const [undo, setUndo] = useState<Undo | null>(null);
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), Math.max(0, undo.expires - Date.now()));
    return () => clearTimeout(id);
  }, [undo]);
  // The first (newest) quiet agent in each group provides the invalidation key.
  // This avoids polling during streaming and still picks up completions on other devices.
  const versions = useAgents({
    where: (a) => !a.background && !busy(a),
    orderBy: ["updatedAt", "desc"],
    groupBy: (a) => ({ key: a.hostId, title: a.updatedAt }),
  });
  const snapshots = useQueries({
    queries: online.map((h) => {
      const v = versions.find((g) => g.key === h.serverId);
      return {
        queryKey: ["open-loop", "requests", h.serverId, v?.title, v?.items.length],
        queryFn: ({ signal }: { signal: AbortSignal }) => readStamps(h.serverId, signal),
        retry: 1,
        staleTime: 20000,
        gcTime: 30000,
        refetchInterval: 120000,
      };
    }),
  });
  // Directory timestamps can change even on read. Keep the last verified data on-screen
  // while the next snapshot is in flight, but never write a decision against that fallback.
  const recent = useRef(new Map<string, Awaited<ReturnType<typeof readStamps>>>());
  useEffect(() => {
    online.forEach((h, i) => {
      const q = snapshots[i];
      if (q.isError) recent.current.delete(h.serverId);
      else if (q.data) recent.current.set(h.serverId, q.data);
    });
  }, [online, snapshots]);
  function stamp(ref: AgentRef, forDisplay = false) {
    const q = snapshots[online.findIndex((h) => h.serverId === ref.hostId)];
    if (!q || q.isError) return;
    const data = q.data ?? (forDisplay && q.isPending ? recent.current.get(ref.hostId) : undefined);
    return data?.[ref.id];
  }
  function lane(a: Agent): Lane {
    return stateOf(a, items[agentKey(a.ref)], stamp(a.ref, true)?.prompt, now);
  }
  function deadline(ref: AgentRef) {
    return items[agentKey(ref)]?.until ?? 0;
  }
  const loading =
    settings.status === "loading" ||
    snapshots.some((s, i) => s.isPending && !recent.current.has(online[i].serverId));
  const failed = snapshots.some((s) => s.isError);
  const unavailable = settings.status === "invalid" || settings.status === "error";
  const retry = () => {
    void settings.reload();
    for (const q of snapshots) void q.refetch();
  };
  async function commit(changes: Change[], move: Move | null): Promise<boolean> {
    if (settings.status !== "ready" || settings.saving || !changes.length) return false;
    const ok = await settings.save({ items: apply(items, changes) }, settings.revision);
    if (!ok) {
      toast.error(t("writeError"));
      await settings.reload();
      return false;
    }
    setNow(Date.now());
    setUndo(
      move === null
        ? null
        : { changes: reverse(items, changes), writes: changes, move, expires: Date.now() + 8000 },
    );
    return true;
  }
  async function move(refs: readonly AgentRef[], target: Move) {
    const changes: Change[] = [];
    for (const ref of refs) {
      const key = agentKey(ref);
      if (target === "inbox") {
        changes.push({ key });
        continue;
      }
      const current = stamp(ref);
      if (!current || current.blocked) {
        if (snapshots[online.findIndex((h) => h.serverId === ref.hostId)]?.isPending)
          toast.show(t("wait"));
        else {
          toast.error(t("check"));
          retry();
        }
        return false;
      }
      changes.push({
        key,
        value: {
          until: target === "done" ? null : target,
          prompt: current.prompt,
          error: current.error,
        },
      });
    }
    return commit(changes, target);
  }
  return {
    t,
    hosts,
    items,
    now,
    lane,
    deadline,
    move,
    undo,
    loading,
    unavailable,
    failed,
    retry,
    saving: settings.saving,
    restore: () => {
      if (!undo) return;
      if (!canUndo(items, undo.writes)) {
        setUndo(null);
        toast.error(t("stale"));
        return;
      }
      return commit(undo.changes, null);
    },
    dismiss: () => setUndo(null),
    hostName: (id: string) => hosts.find((h) => h.serverId === id)?.label ?? id,
  };
}
export type Board = ReturnType<typeof useBoard>;
