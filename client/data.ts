import {
  getPaseoClient,
  useAgents,
  useWorkspaces,
  type WorkspaceRef,
  useHosts,
  useSettings,
  type AgentRef,
} from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { board, display, type Display } from "../shared/board";
import {
  agentKey,
  apply,
  canUndo,
  busy,
  inputOf,
  pendingInput,
  type InputKind,
  reverse,
  stateOf,
  waitingParents,
  type Change,
  type Items,
  type Lane,
} from "../shared/state";
import {
  compareChats,
  freezeOrder,
  groupKey,
  manualGroups,
  parentKey,
  queuedAt,
  visible,
  reorder,
} from "../shared/order";
import { activeSince, childStarts } from "../shared/activity";
import { useWords } from "./i18n";

export type Agent = PluginAgentSnapshot;

type Stamp = {
  startedAt: string | null;
  prompt: string | null;
  error: boolean;
  blocked: boolean;
  waiting: boolean;
  input?: InputKind;
  inputTitle?: string;
};

// UI snapshots omit prompt timestamps and outstanding requests. Keep only the
// request category and first title in memory, never the tools' arguments or chat.
async function readStamps(host: string, signal: AbortSignal) {
  const api = getPaseoClient(host);
  const stamps: Record<string, Stamp> = {};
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
      const waiting = (agent.waitingOn ?? 0) > 0;
      const input = pendingInput(agent.pendingPermissions);
      stamps[agent.id] = {
        input,
        startedAt: agent.activeTurn?.startedAt ?? null,
        inputTitle: agent.pendingPermissions?.[0]?.title,
        waiting,
        prompt: agent.lastUserMessageAt ?? null,
        error: agent.status === "error" || agent.attentionReason === "error",
        blocked: busy(agent, waiting) || !!inputOf(agent, input),
      };
    }
    cursor = res.pageInfo.hasMore ? (res.pageInfo.nextCursor ?? undefined) : undefined;
    if (cursor && seen.has(cursor)) throw new Error("Repeated cursor");
    if (cursor) seen.add(cursor);
  } while (cursor);
  return stamps;
}
// useAgents returns references only. Separate projections also notify us
// when a child changes status, parent, or workspace without changing identity.
function useLiveWork() {
  const groups = useAgents({ groupBy: (a) => a.workspace.key });
  const workspaceOf = new Map<string, string>();
  for (const g of groups) for (const ref of g.items) workspaceOf.set(ref.key, g.key);
  const links = useAgents({
    where: (a) => !a.background,
    groupBy: (a) => parentKey(a) ?? [],
  });
  const parentOf = new Map<string, string>();
  for (const g of links) for (const child of g.items) parentOf.set(child.key, g.key);
  const running = useAgents({ where: (a) => !a.background && busy(a) });
  const active = new Set(running.map((r) => r.key));
  const activeByHost = new Map<string, string[]>();
  for (const ref of running) {
    const ids = activeByHost.get(ref.hostId);
    if (ids) ids.push(ref.id);
    else activeByHost.set(ref.hostId, [ref.id]);
  }
  const permissions = useAgents({
    where: (a) => !a.background && a.attentionReason === "permission",
    groupBy: (a) => a.hostId,
  });
  return {
    workspaceOf,
    parentOf,
    running,
    active,
    activeByHost,
    permissions,
    waiting: waitingParents(active, parentOf, workspaceOf),
  };
}

// Requests may arrive or clear with no change to the visible agent snapshot.
// Re-read the host on either event: resolving one request can leave others open.
function usePermissionEvents(hosts: ReturnType<typeof useHosts>) {
  const cache = useQueryClient();
  useEffect(() => {
    const subscriptions = hosts
      .filter((h) => h.status === "online")
      .map(({ serverId }) => {
        const sub = getPaseoClient(serverId).observeEvents([
          "agent_permission_request",
          "agent_permission_resolved",
        ]);
        sub.subscribe({
          snapshot: () => {},
          update: () => {
            void cache.resetQueries({ queryKey: ["dogear", "requests", serverId] });
          },
        });
        return sub;
      });
    return () => {
      for (const sub of subscriptions)
        void sub.release().catch(() => {
          /* host disconnected */
        });
    };
  }, [hosts, cache]);
}

const empty: Items = {};
export type Move = "done" | "inbox" | number;
type Undo = { changes: Change[]; writes: Change[]; move: Move; expires: number };
export function useBoard() {
  const t = useWords();
  const settings = useSettings(board);
  const live = useLiveWork();
  const toast = useToast();
  const hosts = useHosts();
  usePermissionEvents(hosts);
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
  // Quiet timestamps track completions. Busy membership and permission IDs
  // catch handoffs without fetching an entire directory for every streamed token.
  const versions = useAgents({
    where: (a) => !a.background && !busy(a),
    orderBy: ["updatedAt", "desc"],
    groupBy: (a) => ({ key: a.hostId, title: a.updatedAt }),
  });
  const snapshots = useQueries({
    queries: online.map((h) => {
      const v = versions.find((g) => g.key === h.serverId);
      const running = live.activeByHost.get(h.serverId);
      const permissions = live.permissions
        .find((g) => g.key === h.serverId)
        ?.items.map((r) => r.id);
      return {
        queryKey: [
          "dogear",
          "requests",
          h.serverId,
          v?.title,
          v?.items.length,
          running,
          permissions,
        ],
        queryFn: ({ signal }: { signal: AbortSignal }) => readStamps(h.serverId, signal),
        retry: 1,
        staleTime: 20000,
        // An old attention signature can recur as soon as a request is answered.
        gcTime: 0,
        refetchInterval: running || permissions ? 15000 : 120000,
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
  function input(a: Agent) {
    return inputOf(a, stamp(a.ref, true)?.input);
  }
  function lane(a: Agent): Lane {
    const snapshot = stamp(a.ref, true);
    return stateOf(
      a,
      items[agentKey(a.ref)],
      snapshot?.prompt,
      now,
      live.waiting.has(a.ref.key) || snapshot?.waiting,
      snapshot?.input,
    );
  }
  // Record starts even while the sidebar is on another tab. Activity timestamps
  // change during streaming and cannot anchor a stopwatch.
  const activeRefs = useAgents({ where: (a) => !a.background && lane(a) === "running" });
  const observed = useRef(new Map<string, number>());
  useEffect(() => {
    const now = Date.now();
    observed.current = new Map(activeRefs.map((r) => [r.key, observed.current.get(r.key) ?? now]));
  }, [activeRefs]);
  let children: Map<string, number> | undefined;
  function since(a: Agent) {
    const snapshot = stamp(a.ref, true);
    const waiting = a.status === "idle" && (live.waiting.has(a.ref.key) || !!snapshot?.waiting);
    if (waiting && !snapshot?.startedAt && !snapshot?.prompt) {
      children ??= childStarts(
        live.running.map((r) => ({ key: r.key, startedAt: stamp(r, true)?.startedAt })),
        live.parentOf,
        live.workspaceOf,
      );
    }
    return activeSince(
      snapshot,
      waiting,
      children?.get(a.ref.key),
      observed.current.get(a.ref.key) ?? Date.now(),
      a.lastActivityAt,
    );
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
  const order = settings.status === "ready" ? settings.values.order : [];
  const groupOrder = settings.status === "ready" ? settings.values.groupOrder : [];
  async function saveOrder(next: readonly string[], groups: readonly string[]) {
    if (settings.status !== "ready" || settings.saving) return false;
    const ok = await settings.save(
      { ...settings.values, order: [...next], groupOrder: [...groups] },
      settings.revision,
    );
    if (!ok) {
      toast.error(t("writeError"));
      await settings.reload();
    }
    return ok;
  }
  function entered(a: Agent) {
    return queuedAt(a.createdAt, stamp(a.ref, true)?.prompt, items[agentKey(a.ref)], now);
  }
  async function commit(changes: Change[], move: Move | null): Promise<boolean> {
    if (settings.status !== "ready" || settings.saving || !changes.length) return false;
    const ok = await settings.save(
      { ...settings.values, items: apply(items, changes) },
      settings.revision,
    );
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
      if (
        !current ||
        current.blocked ||
        live.active.has(ref.key) ||
        live.waiting.has(ref.key) ||
        live.permissions.some((g) => g.items.some((r) => r.key === ref.key))
      ) {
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
    workspaceOf: live.workspaceOf,
    order,
    groupOrder,
    saveOrder,
    entered,
    now,
    lane,
    since,
    input,
    inputTitle: (ref: AgentRef) => stamp(ref, true)?.inputTitle,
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
    hostName: (id: string) => hosts.find((h) => h.serverId === id)?.label ?? id,
  };
}
export type Board = ReturnType<typeof useBoard>;

const defaults = display.schema.parse({});
export function useVisibility({ workspaceOf, input }: Board) {
  const settings = useSettings(display);
  const options = settings.status === "ready" ? settings.values : defaults;
  const toast = useToast(),
    t = useWords();
  async function change(patch: Partial<Display>) {
    if (settings.status !== "ready" || settings.saving) return;
    if (!(await settings.save({ ...options, ...patch }, settings.revision))) {
      toast.error(t("viewError"));
      await settings.reload();
    }
  }
  return {
    workspaceOf,
    options,
    change,
    ready: settings.status === "ready" && !settings.saving,
    includes: (a: Agent) => visible(a, workspaceOf, options.helpers, input(a)),
  };
}

// Use the same projection for the launcher and the view, including filtered hosts
// and background/archiving workspaces. A group is represented by its first workspace.
export function useLanes(b: Board) {
  const view = useVisibility(b);
  const { options } = view;
  const projects = useWorkspaces({
    hosts: options.host ? [options.host] : undefined,
    where: (w) => !w.background && !w.archivingAt,
    groupBy: (w) => w.project?.key ?? "",
  });
  const workspaces = new Map<string, { ref: WorkspaceRef; project: string }>();
  for (const p of projects)
    for (const ref of p.items) workspaces.set(ref.key, { ref, project: p.key });
  const grouped = useAgents({
    where: (a) => workspaces.has(a.workspace.key) && view.includes(a),
    groupBy: b.lane,
  });
  return {
    ...view,
    workspaces,
    grouped,
    pending: grouped.find((g) => g.key === "inbox")?.items.length ?? 0,
  };
}

export function useListing(b: Board, lane: Lane) {
  const view = useLanes(b);
  const { options, workspaceOf, workspaces, grouped } = view;
  const inLane = new Set(grouped.find((g) => g.key === lane)?.items.map((r) => r.key));
  const ranks = new Map(b.order.map((key, i) => [key, i]));
  const list = useAgents({
    where: (a) => inLane.has(a.ref.key),
    orderBy: compareChats<Agent>(
      options.sort,
      ranks,
      lane === "later",
      (a) => b.deadline(a.ref),
      b.entered,
      b.input,
    ),
  });
  const buckets = new Map<string, { workspace: WorkspaceRef; rows: AgentRef[] }>();
  for (const r of list) {
    const ws = workspaces.get(workspaceOf.get(r.key)!)!;
    const key = groupKey(options.grouping, ws.ref.key, ws.project);
    let g = buckets.get(key);
    if (!g) {
      g = { workspace: ws.ref, rows: [] };
      buckets.set(key, g);
    }
    g.rows.push(r);
  }
  const manual = options.sort === "manual";
  const keys = [...buckets.keys()];
  if (manual && options.grouping !== "noGrouping") manualGroups(keys, b.groupOrder);
  const multiHost = !options.host && b.hosts.length > 1;
  const groups = keys.map((key) => ({ key, ...buckets.get(key)! }));

  // A group move also freezes the chat order on first leaving automatic
  // sorting. A chat move captures the group positions too, even on old boards.
  async function arrange(from: number, to: number, rows?: readonly AgentRef[]) {
    if (!view.ready || b.saving || from === to) return;
    const chats = list.map((r) => r.key);
    const visibleGroups = options.grouping === "noGrouping" ? [] : keys;
    let order: readonly string[] = b.order,
      groupOrder: readonly string[] = b.groupOrder;
    if (rows) {
      order = reorder(
        b.order,
        chats,
        rows.map((r) => r.key),
        from,
        to,
      );
      if (order === b.order) return;
      if (visibleGroups.length) groupOrder = freezeOrder(b.groupOrder, visibleGroups);
    } else {
      groupOrder = reorder(b.groupOrder, visibleGroups, visibleGroups, from, to);
      if (groupOrder === b.groupOrder) return;
      if (!manual) order = freezeOrder(b.order, chats);
    }
    if ((await b.saveOrder(order, groupOrder)) && !manual) await view.change({ sort: "manual" });
  }
  return { ...view, multiHost, groups, keys, arrange };
}
