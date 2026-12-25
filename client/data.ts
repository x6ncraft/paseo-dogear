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
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { board, display, type Display } from "../shared/board";
import {
  agentKey,
  apply,
  canUndo,
  busy,
  freshFinish,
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
import { requestKey, verified, watchRequests } from "./refresh";
import { renewalsFor } from "./renewals";
import { useWords } from "./i18n";

export type Agent = PluginAgentSnapshot;

type Stamp = {
  startedAt: string | null;
  prompt: string | null;
  attention: string | null;
  requiresAttention: boolean;
  attentionReason: string | null;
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
        attention: agent.requiresAttention ? (agent.attentionTimestamp ?? null) : null,
        requiresAttention: !!agent.requiresAttention,
        attentionReason: agent.attentionReason ?? null,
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
  const activeHosts = new Set(running.map((r) => r.hostId));
  const permissions = useAgents({
    where: (a) => !a.background && a.attentionReason === "permission",
    groupBy: (a) => a.hostId,
  });
  return {
    workspaceOf,
    parentOf,
    running,
    active,
    activeHosts,
    permissions,
    waiting: waitingParents(active, parentOf, workspaceOf),
  };
}

function subscribe(host: string, notify: () => void) {
  const sub = getPaseoClient(host).observeEvents([
    "agent_permission_request",
    "agent_permission_resolved",
  ]);
  sub.subscribe({ snapshot: () => {}, update: notify });
  return () => {
    void sub.release().catch(() => {
      /* host disconnected */
    });
  };
}

function usePermissionEvents(versions: Map<string, string>) {
  const cache = useQueryClient();
  const attached = useMemo(() => new Map<string, ReturnType<typeof watchRequests>>(), [cache]);
  useLayoutEffect(() => {
    return () => {
      for (const watch of attached.values()) watch.release();
      attached.clear();
    };
  }, [attached]);
  useLayoutEffect(() => {
    for (const [id, watch] of attached) {
      if (versions.has(id)) continue;
      attached.delete(id);
      watch.release();
    }
    for (const [id, signature] of versions) {
      const watch = attached.get(id);
      if (watch) {
        watch.update(signature);
        continue;
      }
      try {
        attached.set(
          id,
          watchRequests(cache, id, signature, (notify) => subscribe(id, notify)),
        );
      } catch {
        // The host disconnected between useHosts and getPaseoClient. Retry next render.
        void cache.invalidateQueries({
          queryKey: requestKey(id),
          exact: true,
          refetchType: "none",
        });
      }
    }
  }, [attached, cache, versions]);
}

// Paseo omits values during a settings reload or error. Keep the last values
// for display only. Saves always require ready settings and a current revision.
function useLastReady<T>(value: T | undefined) {
  const last = useRef<T>(undefined);
  useLayoutEffect(() => {
    if (value !== undefined) last.current = value;
  }, [value]);
  return value ?? last.current;
}

const empty: Items = {};
export type Move = "done" | "inbox" | number;
type Undo = {
  refs: readonly AgentRef[];
  changes: Change[];
  writes: Change[];
  move: Move;
  expires: number;
};
export function useBoard() {
  const t = useWords();
  const settings = useSettings(board);
  const live = useLiveWork();
  const toast = useToast();
  const hosts = useHosts();
  const cache = useQueryClient();
  const saved = useLastReady(settings.status === "ready" ? settings.values : undefined);
  const items = saved?.items ?? empty;
  // A just-renewed decision can be newer than the last 15-second clock tick.
  const [, tick] = useReducer((value: number) => value + 1, 0);
  const now = Date.now();
  const [undo, setUndo] = useState<Undo | null>(null);
  useEffect(() => {
    const clock = setInterval(tick, 15000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), Math.max(0, undo.expires - Date.now()));
    return () => clearTimeout(id);
  }, [undo]);
  // The SDK keeps only the first title in each group. Project each agent
  // separately so a quiet host's second or later chat can signal a finish.
  const versions = useAgents({
    where: (a) => !a.background,
    groupBy: (a) => ({
      key: a.ref.key,
      title: JSON.stringify([busy(a) ? null : a.updatedAt, a.requiresAttention, a.attentionReason]),
    }),
  });
  const versionsByHost = useMemo(() => {
    const byHost = new Map<string, string[]>();
    for (const { key, title, items } of versions) {
      const host = items[0].hostId;
      const group = byHost.get(host) ?? [];
      group.push(key + title);
      byHost.set(host, group);
    }
    return new Map(Array.from(byHost, ([id, group]) => [id, JSON.stringify(group.sort())]));
  }, [versions]);
  const signatures = new Map<string, string>();
  const snapshots = useQueries({
    queries: hosts.map(({ serverId: id, status }) => {
      const active = live.activeHosts.has(id) || live.permissions.some((g) => g.key === id);
      if (status === "online") signatures.set(id, versionsByHost.get(id) ?? "[]");
      return {
        queryKey: requestKey(id),
        queryFn: ({ signal }: { signal: AbortSignal }) => readStamps(id, signal),
        enabled: status === "online",
        retry: 1,
        staleTime: 20000,
        gcTime: 5 * 60_000,
        refetchInterval: active ? 15000 : 120000,
      };
    }),
  });
  usePermissionEvents(signatures);
  // An unsuccessful background fetch still has the last complete data. Keep
  // observing offline hosts too, so a reconnect never starts with an empty cache.
  const byHost = new Map(hosts.map((h, i) => [h.serverId, snapshots[i]]));
  function stamp(ref: AgentRef) {
    return byHost.get(ref.hostId)?.data?.[ref.id];
  }
  const queue = renewalsFor(cache);
  const spaces = useWorkspaces({ where: (w) => !w.background && !w.archivingAt });
  const activeSpaces = useMemo(() => new Set(spaces.map((w) => w.key)), [spaces]);
  const finished = useAgents({
    where: (a) =>
      !a.background &&
      activeSpaces.has(a.workspace.key) &&
      a.requiresAttention &&
      a.attentionReason === "finished" &&
      !busy(a),
  });
  function checked(ref: Pick<AgentRef, "hostId" | "id">) {
    const { hostId } = ref;
    const result = verified<Record<string, Stamp>>(cache, hostId, signatures.has(hostId));
    return { current: result.data?.[ref.id], reason: result.reason };
  }
  useLayoutEffect(() => {
    if (!saved) return;
    for (const ref of finished) {
      const q = byHost.get(ref.hostId);
      if (q?.isFetching || live.waiting.has(ref.key)) continue;
      const { current } = checked(ref);
      if (current) queue.observe(ref, items[ref.key], current, now);
    }
  });
  useEffect(() => {
    if (settings.status !== "ready" || settings.saving) return;
    void queue
      .flush(
        settings,
        (ref) => {
          const space = live.workspaceOf.get(ref.key);
          if (
            !space ||
            !activeSpaces.has(space) ||
            live.active.has(ref.key) ||
            live.waiting.has(ref.key)
          )
            return;
          return checked(ref).current;
        },
        now,
      )
      .then((ok) => {
        if (ok === false) {
          toast.error(t("writeError"));
          void settings.reload();
        }
      });
  });
  function decision(ref: AgentRef) {
    return queue.display(ref.key, items[ref.key]);
  }
  // Partial startup: wait for each host once. If the first read failed and
  // unverified rows are already visible, keep them visible during its retry.
  function pendingHost(ref: AgentRef) {
    const q = byHost.get(ref.hostId);
    return signatures.has(ref.hostId) && !!q?.isPending && !q.isFetched;
  }
  function input(a: Agent) {
    return inputOf(a, stamp(a.ref)?.input);
  }
  function lane(a: Agent): Lane {
    const snapshot = stamp(a.ref);
    return stateOf(
      a,
      decision(a.ref),
      snapshot?.prompt,
      now,
      live.waiting.has(a.ref.key) || snapshot?.waiting,
      snapshot?.input,
      snapshot?.attentionReason === "finished" ? snapshot.attention : null,
    );
  }
  // Record starts even while the sidebar is on another tab. Activity timestamps
  // change during streaming and cannot anchor a stopwatch.
  const activeRefs = useAgents({ where: (a) => !a.background && lane(a) === "running" });
  const previous = useRef(new Map<string, number>());
  const observed = useMemo(() => {
    const now = Date.now();
    return new Map(activeRefs.map((r) => [r.key, previous.current.get(r.key) ?? now]));
  }, [activeRefs]);
  useEffect(() => {
    previous.current = observed;
  }, [observed]);
  let children: Map<string, number> | undefined;
  function since(a: Agent) {
    const snapshot = stamp(a.ref);
    const waiting = a.status === "idle" && (live.waiting.has(a.ref.key) || !!snapshot?.waiting);
    if (waiting) {
      children ??= childStarts(
        live.running.map((r) => ({ key: r.key, startedAt: stamp(r)?.startedAt })),
        live.parentOf,
        live.workspaceOf,
      );
    }
    return activeSince(
      snapshot,
      waiting,
      children?.get(a.ref.key),
      observed.get(a.ref.key),
      a.lastActivityAt,
      items[agentKey(a.ref)],
    );
  }
  function deadline(ref: AgentRef) {
    return items[agentKey(ref)]?.until ?? 0;
  }
  const unavailable = settings.status === "invalid" || settings.status === "error";
  const online = snapshots.filter((_, i) => hosts[i].status === "online");
  const failed = queue.stalled || online.some((s) => s.isError);
  const shown = useRef(false);
  const loading =
    !shown.current &&
    !unavailable &&
    (!saved || (online.length > 0 && online.every((s) => s.isPending && !s.isFetched)));
  useLayoutEffect(() => {
    if (!loading && saved) shown.current = true;
  }, [loading, saved]);
  const retry = () => {
    if (queue.stalled) {
      queue.retry();
      tick();
    }
    if (unavailable) void settings.reload();
    for (const q of online) if (q.isError) void q.refetch();
  };
  const order = saved?.order ?? [];
  const groupOrder = saved?.groupOrder ?? [];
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
    const snapshot = stamp(a.ref);
    const mark = decision(a.ref);
    const finish =
      snapshot?.attentionReason === "finished" && snapshot.prompt === mark?.prompt
        ? freshFinish(a, mark, snapshot.attention)
        : undefined;
    return queuedAt(a.createdAt, snapshot?.prompt, mark, now, finish);
  }
  async function commit(changes: Change[], action?: { refs: readonly AgentRef[]; move: Move }) {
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
    setUndo(
      action
        ? {
            ...action,
            changes: reverse(items, changes),
            writes: changes,
            expires: Date.now() + 8000,
          }
        : null,
    );
    return true;
  }
  function writable(ref: AgentRef) {
    const { hostId } = ref;
    const { current, reason } = checked(ref);
    if (
      !current ||
      current.prompt !== stamp(ref)?.prompt ||
      current.attention !== stamp(ref)?.attention ||
      current.blocked ||
      live.active.has(ref.key) ||
      live.waiting.has(ref.key) ||
      live.permissions.some((g) => g.items.some((r) => r.key === ref.key))
    ) {
      if (reason === "wait") toast.show(t("wait"));
      else {
        toast.error(t("check"));
        void cache.invalidateQueries({ queryKey: requestKey(hostId), exact: true });
      }
      return;
    }
    return current;
  }
  async function move(refs: readonly AgentRef[], target: Move) {
    const changes: Change[] = [];
    for (const ref of refs) {
      const key = agentKey(ref);
      const current = writable(ref);
      if (!current) return false;
      if (target === "inbox") {
        changes.push({ key });
        continue;
      }
      changes.push({
        key,
        value: {
          until: target === "done" ? null : target,
          prompt: current.prompt,
          attention: current.attention,
          error: current.error,
        },
      });
    }
    return commit(changes, { refs, move: target });
  }
  return {
    t,
    hosts,
    workspaceOf: live.workspaceOf,
    pendingHost,
    order,
    groupOrder,
    saveOrder,
    entered,
    now,
    lane,
    since,
    input,
    inputTitle: (ref: AgentRef) => stamp(ref)?.inputTitle,
    deadline,
    move,
    undo,
    loading,
    unavailable,
    missing: unavailable && !saved,
    failed,
    renewalFailed: queue.stalled,
    retry,
    saving: settings.status !== "ready" || settings.saving,
    restore: () => {
      if (!undo) return;
      if (!canUndo(items, undo.writes)) {
        setUndo(null);
        toast.error(t("stale"));
        return;
      }
      if (undo.refs.every(writable)) return commit(undo.changes);
    },
    hostName: (id: string) => hosts.find((h) => h.serverId === id)?.label ?? id,
  };
}
export type Board = ReturnType<typeof useBoard>;

const defaults = display.schema.parse({});
export function useVisibility({ workspaceOf, input, pendingHost }: Board) {
  const settings = useSettings(display);
  const options =
    useLastReady(settings.status === "ready" ? settings.values : undefined) ?? defaults;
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
    includes: (a: Agent) =>
      !pendingHost(a.ref) && visible(a, workspaceOf, options.helpers, input(a)),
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
