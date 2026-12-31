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
import { useQueries, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useSyncExternalStore,
} from "react";
import { board, display, type Display } from "../shared/board";
import {
  agentKey,
  apply,
  busy,
  freshFinish,
  inputOf,
  pendingInput,
  pinned,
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
  reconcileReminders,
  manualGroups,
  parentKey,
  queuedAt,
  visible,
  reorder,
} from "../shared/order";
import { childStarts, runningClock, settleClock, type ActivityClock } from "../shared/activity";
import { familyFor, legacyChanges, planMove, type Move, type Review } from "../shared/cascade";
import { matchesReceipt, undoFor, type Receipt, type Witness } from "./undo";
import { requestKey, verified, watchRequests } from "./refresh";
import { renewalsFor } from "./renewals";
import { useWords } from "./i18n";

export type Agent = PluginAgentSnapshot;

type Stamp = Review & {
  startedAt: string | null;
  heartbeat: boolean;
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
      if (agent.archivedAt || agent.background || agent.lastUserMessageAt === undefined) continue;
      const waiting = (agent.waitingOn ?? 0) > 0;
      const input = pendingInput(agent.pendingPermissions);
      stamps[agent.id] = {
        status: agent.status,
        input,
        startedAt: agent.activeTurn?.startedAt ?? null,
        heartbeat: (agent.backgroundWork?.heartbeatCount ?? 0) > 0,
        inputTitle: agent.pendingPermissions?.[0]?.title,
        waiting,
        prompt: agent.lastUserMessageAt,
        attention: agent.requiresAttention ? (agent.attentionTimestamp ?? null) : null,
        requiresAttention: !!agent.requiresAttention,
        attentionReason: agent.attentionReason ?? null,
        error: agent.status === "error" || agent.attentionReason === "error",
        blocked: busy(agent, waiting) || !!inputOf(agent, input) || !!agent.nextTurnPending,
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
  const groups = useAgents({ where: (a) => !a.background, groupBy: (a) => a.workspace.key });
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
// The launcher, sidebar and composer observe the same installation. Keep
// clocks alive across surface unmounts without writing to the host board.
const clocksByClient = new WeakMap<QueryClient, Map<string, ActivityClock>>();
function clocksFor(cache: QueryClient) {
  let clocks = clocksByClient.get(cache);
  if (!clocks) {
    clocks = new Map();
    clocksByClient.set(cache, clocks);
  }
  return clocks;
}
export type { Move };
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
  const receipts = undoFor(cache);
  const undo = useSyncExternalStore(receipts.subscribe, receipts.snapshot);
  useEffect(() => {
    const clock = setInterval(tick, 15000);
    return () => clearInterval(clock);
  }, []);
  // The SDK keeps only the first title in each group. Project each agent
  // separately so a quiet host's second or later chat can signal a finish.
  const versions = useAgents({
    where: (a) => !a.background,
    groupBy: (a) => ({
      key: a.ref.key,
      title: JSON.stringify([
        busy(a) ? null : a.updatedAt,
        a.requiresAttention,
        a.attentionReason,
        a.status === "error",
        a.workspace.key,
        parentKey(a),
      ]),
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
  const foreground = useMemo(() => new Map(versions.map((g) => [g.key, g.items[0]])), [versions]);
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
  const family = familyFor(foreground, live.workspaceOf, live.parentOf);
  const working = new Set(live.active);
  for (const ref of foreground.values()) if (stamp(ref)?.waiting) working.add(ref.key);
  const waitingOnChildren = waitingParents(working, family.parents, live.workspaceOf);
  // Queries may retain an older display snapshot during a refresh. Only a
  // verified, matching host result can participate in a write or its inverse.
  function review(key: string) {
    const ref = foreground.get(key);
    const space = live.workspaceOf.get(key);
    if (!ref || !space || !activeSpaces.has(space)) return;
    const { current } = checked(ref);
    const rendered = stamp(ref);
    if (!current || current !== rendered) return;
    const snapshot = { ...current, workspace: space, parent: family.parents.get(key) };
    if (
      live.active.has(key) ||
      waitingOnChildren.has(key) ||
      live.permissions.some((g) => g.items.some((r) => r.key === key))
    )
      return { ...snapshot, blocked: true };
    return snapshot;
  }
  function settledReview(key: string) {
    return queue.renewing(key, items[key]) ? undefined : review(key);
  }
  useLayoutEffect(() => {
    if (!saved) return;
    for (const ref of finished) {
      const q = byHost.get(ref.hostId);
      if (q?.isFetching || waitingOnChildren.has(ref.key)) continue;
      const { current } = checked(ref);
      if (current) queue.observe(ref, items[ref.key], current, now);
    }
  });
  useEffect(() => {
    if (settings.status !== "ready" || settings.saving) return;
    void queue
      .flush(
        settings,
        (ref) => review(ref.key),
        now,
        () => legacyChanges(family, settings.values.items, settledReview, now),
      )
      .then((ok) => {
        if (ok === false) {
          toast.error(t("writeError"));
          void settings.reload();
        }
      });
  });
  function decision(key: string) {
    return queue.display(key, items[key]);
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
  function rawLane(a: Agent): Lane {
    const snapshot = stamp(a.ref);
    return stateOf(
      a,
      decision(a.ref.key),
      snapshot?.prompt,
      now,
      waitingOnChildren.has(a.ref.key) || snapshot?.waiting,
      snapshot?.input,
      snapshot?.attentionReason === "finished" ? snapshot.attention : null,
    );
  }
  // Subscribe to the lane of every foreground chat before filtering. A hidden
  // ancestor can change which of its descendants represents the open work.
  const all = useAgents({ where: (a) => !a.background, groupBy: rawLane });
  const raw = new Map<string, Lane>();
  for (const group of all) for (const ref of group.items) raw.set(ref.key, group.key as Lane);
  const lanes = reconcileReminders(family, raw, decision);
  function lane(a: Agent) {
    return lanes.get(a.ref.key) ?? rawLane(a);
  }
  function includes(a: Agent, helpers: boolean) {
    return (
      !a.background &&
      activeSpaces.has(a.workspace.key) &&
      !pendingHost(a.ref) &&
      visible(a.ref.key, family, lanes, helpers, input(a), decision(a.ref.key))
    );
  }
  function canPin(ref: AgentRef) {
    return family.parents.has(ref.key) && !pinned(decision(ref.key));
  }
  // Record starts even while the sidebar is on another tab. Activity timestamps
  // change during streaming and cannot anchor a stopwatch.
  const activeRefs = all.find((group) => group.key === "running")?.items ?? [];
  const clocks = clocksFor(cache);
  const activeKeys = new Set(activeRefs.map((r) => r.key));
  let children: Map<string, number> | undefined;
  function running(ref: AgentRef, current: Stamp | undefined) {
    const waiting = waitingOnChildren.has(ref.key) || !!current?.waiting;
    if (waiting) {
      children ??= childStarts(
        live.running.map((r) => ({ key: r.key, startedAt: checked(r).current?.startedAt })),
        family.parents,
        live.workspaceOf,
      );
    }
    return runningClock(clocks.get(ref.key), saved ? current : undefined, {
      now,
      waiting,
      child: children?.get(ref.key),
      mark: items[ref.key],
    });
  }
  useLayoutEffect(() => {
    // Verify once per host after subscription changes have invalidated old
    // results. An offline or refreshing host cannot confirm a quiet period.
    const ready = new Map(
      hosts.map(
        ({ serverId: id }) =>
          [id, verified<Record<string, Stamp>>(cache, id, signatures.has(id)).data] as const,
      ),
    );
    if (hosts.length && [...ready.values()].every(Boolean)) {
      for (const key of clocks.keys()) if (!foreground.has(key)) clocks.delete(key);
    }
    for (const ref of foreground.values()) {
      const current = ready.get(ref.hostId)?.[ref.id];
      if (current && current !== stamp(ref)) continue;
      if (activeKeys.has(ref.key)) {
        clocks.set(ref.key, running(ref, current));
      } else if (
        current &&
        !current.blocked &&
        !current.startedAt &&
        current.status !== "initializing" &&
        !live.active.has(ref.key) &&
        !waitingOnChildren.has(ref.key)
      ) {
        const finished = current.attentionReason === "finished" || current.status !== "idle";
        clocks.set(ref.key, settleClock(clocks.get(ref.key), current.prompt, finished, now));
      }
    }
  });
  function since(a: Agent) {
    const clock = running(a.ref, checked(a.ref).current);
    return clock.runStart ?? clock.observed ?? now;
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
    const mark = decision(a.ref.key);
    const finish =
      snapshot?.attentionReason === "finished" && snapshot.prompt === mark?.prompt
        ? freshFinish(a, mark, snapshot.attention)
        : undefined;
    return queuedAt(a.createdAt, snapshot?.prompt, mark, now, finish);
  }
  async function commit(
    changes: Change[],
    action?: Pick<Receipt, "move" | "witnesses" | "childCount" | "changes">,
  ) {
    if (settings.status !== "ready" || settings.saving || !changes.length) return false;
    const ok = await settings.save(
      { ...settings.values, items: apply(items, changes) },
      settings.revision,
    );
    if (!ok) {
      toast.error(t(action ? "writeError" : "stale"));
      await settings.reload();
      return false;
    }
    receipts.set(
      action
        ? {
            ...action,
            writes: changes,
            expires: Date.now() + 8000,
          }
        : null,
    );
    return true;
  }
  function unverified(ref: AgentRef) {
    if (checked(ref).reason === "wait") toast.show(t("wait"));
    else {
      toast.error(t("check"));
      void cache.invalidateQueries({ queryKey: requestKey(ref.hostId), exact: true });
    }
    return false;
  }
  async function move(refs: readonly AgentRef[], target: Move) {
    const roots = new Set(refs.map((r) => r.key));
    const snapshots = new Map<string, Review>();
    for (const ref of refs) {
      const current = review(ref.key);
      if (!current || current.blocked) return unverified(ref);
      snapshots.set(ref.key, current);
    }
    // A finish may have been read before its automatic write succeeded.
    // Plan and undo against the displayed decision, but save against the
    // original board revision. A pending finish never blocks a new action.
    const effective = { ...items };
    for (const key of Object.keys(effective)) {
      const mark = decision(key)!;
      effective[key] =
        raw.get(key) === "later" && lanes.get(key) === "inbox" ? { ...mark, until: 0 } : mark;
    }
    let missing: AgentRef | undefined;
    const changes = planMove(
      family,
      roots,
      target,
      effective,
      (key) => {
        const current = snapshots.get(key) ?? review(key);
        if (current) snapshots.set(key, current);
        else missing = foreground.get(key);
        return current;
      },
      Date.now(),
    );
    if (missing) return unverified(missing);
    const witnesses = new Map<AgentRef, Witness>();
    const inverse = reverse(items, changes);
    for (const [index, { key, value }] of changes.entries()) {
      const snapshot = snapshots.get(key)!;
      // A read can clear Paseo's alert while the automatic Inbox write is
      // retrying. Acknowledge that completion and undo to the visible Inbox.
      const renewal = queue.renewing(key, items[key]);
      if (renewal && renewal.prompt === snapshot.prompt) {
        inverse[index].value = renewal;
        if (value && !snapshot.attention) value.attention = renewal.attention;
      }
      witnesses.set(foreground.get(key)!, {
        workspace: snapshot.workspace,
        parent: snapshot.parent,
        prompt: snapshot.prompt,
        attention: snapshot.attention,
        error: snapshot.error,
        attentionReason: snapshot.attentionReason,
        requiresAttention: snapshot.requiresAttention,
      });
    }
    return commit(changes, {
      changes: inverse,
      witnesses,
      move: target,
      childCount: changes.length - roots.size,
    });
  }
  function restore() {
    if (!undo || undo !== receipts.snapshot()) return;
    for (const ref of undo.witnesses.keys()) {
      if (checked(ref).reason) return unverified(ref);
    }
    if (!matchesReceipt(undo, items, (ref) => settledReview(ref.key), Date.now())) {
      receipts.set(null);
      toast.error(t("stale"));
      return;
    }
    return commit(undo.changes);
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
    includes,
    canPin,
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
    restore,
    hostName: (id: string) => hosts.find((h) => h.serverId === id)?.label ?? id,
  };
}
export type Board = ReturnType<typeof useBoard>;

const defaults = display.schema.parse({});
function useVisibility({ workspaceOf, includes }: Board) {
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
    includes: (a: Agent) => includes(a, options.helpers),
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
