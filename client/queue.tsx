import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { lanes, type Lane } from "../shared/state";
import { useBoard, useListing } from "./data";
import { Action, glyphs, palette, type UI } from "./controls";
import { hostNotices } from "./refresh";
import { mark, restingMark } from "./brand";
import type { HeaderSlot } from "./header";
import { Hints, useHints, SidebarFrame } from "./hints";
import { when } from "./i18n";
import type { DragSource } from "./web";
import { Section } from "./rows";
import { DisplayMenu } from "./menu";

function LaneTab({
  ui,
  label,
  count,
  loading,
  showCount,
  selected,
  fontSize,
  onPress,
}: {
  ui: UI;
  label: string;
  count: number;
  loading: boolean;
  showCount: boolean;
  selected: boolean;
  fontSize: number;
  onPress: () => void;
}) {
  const { c } = ui;
  const [hover, setHover] = useState(false);
  const color = selected || hover ? c.foreground : c.foregroundMuted;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label + " · " + (loading ? "–" : count)}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={({ pressed }) => ({
        flexGrow: 1,
        alignItems: "center",
        height: ui.compact ? 40 : 36,
        backgroundColor: pressed ? ui.rowPressed : "transparent",
      })}
    >
      <View style={{ height: "100%", flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text numberOfLines={1} style={{ fontSize, color, fontWeight: "500" }}>
          {label}
        </Text>
        {showCount && (count > 0 || loading) && (
          <Text
            numberOfLines={1}
            style={{
              color: c.foregroundMuted,
              fontSize: fontSize - 1,
              fontVariant: ["tabular-nums"],
            }}
          >
            {loading ? "–" : count}
          </Text>
        )}
        {selected && (
          <View
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: 2,
              borderRadius: 1,
              backgroundColor: c.foreground,
            }}
          />
        )}
      </View>
    </Pressable>
  );
}

function StatusRow({
  ui,
  icon,
  label,
  detail,
  clear,
  onPress,
}: {
  ui: UI;
  icon: "WifiOff" | "ListFilter" | "RefreshCw";
  label: string;
  detail?: string;
  clear?: string;
  onPress?: () => void;
}) {
  const [hover, setHover] = useState(false);
  const { c } = ui;
  const retry = icon === "RefreshCw";
  const color = hover ? c.foreground : c.foregroundMuted;
  const layout = {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    minHeight: ui.statusHeight,
    gap: 8,
    borderRadius: 6,
  } as const;
  const content = (
    <>
      <View style={{ width: 16, alignItems: "center" }}>
        <Icon name={icon} size={14} color={color} />
      </View>
      <Text
        numberOfLines={retry ? 2 : 1}
        style={[
          retry ? ui.small : ui.sectionLabel,
          { flex: 1, minWidth: 0, color, fontWeight: "400" },
        ]}
      >
        {label}
      </Text>
      {detail && (
        <Text
          numberOfLines={1}
          style={[ui.small, retry && { color: c.foreground, fontWeight: "500" }]}
        >
          {detail}
        </Text>
      )}
      {clear && <Icon name="X" size={14} color={color} />}
    </>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label + " · " + detail} style={layout}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={clear ? [detail, clear].filter(Boolean).join(" · ") : detail}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={({ pressed }) => [
        layout,
        { backgroundColor: pressed ? ui.rowPressed : hover ? ui.rowHover : "transparent" },
      ]}
    >
      {content}
    </Pressable>
  );
}

export function Queue({
  active,
  navigation,
  theme,
  layout,
  exit,
  header,
}: PluginSidebarViewProps & { header: HeaderSlot; exit: () => void }) {
  const compact = layout.compact || layout.platform !== "web";
  const ui = useMemo(() => palette(theme, compact), [theme, compact]);
  const { c } = ui;
  const b = useBoard(),
    { t } = b;
  const [lane, setLane] = useState<Lane>("inbox");
  const view = useListing(b, lane);
  const { options, grouped, groups, keys, arrange } = view;
  const { host, helpers } = options;
  const [fontLimit, resize] = useState(14);
  const tabSize = Math.min(ui.normal.fontSize ?? 13, fontLimit);
  const [folded, setFolded] = useState(() => new Set<string>());
  function toggleGroup(id: string) {
    setFolded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  const groupSource = useRef<DragSource>(null);
  const ctx = {
    grouped: options.grouping !== "noGrouping",
    byWorkspace: options.grouping === "byWorkspace",
    ui,
    b,
    lane,
    groupSource,
    keys,
    arrange,
    draggable: !ui.compact && view.ready && !b.saving,
    multiHost: view.multiHost,
    active,
    navigation,
    manual: options.sort === "manual",
  };
  const [display, showDisplay] = useState(false);
  const hints = useHints();
  const trouble = b.unavailable || b.failed;
  const notices = hostNotices(b.hosts, host);
  const hasStatus = notices.length > 0 || trouble;
  const allOffline = notices.filter((h) => h.offline).length === b.hosts.length;
  const hostRows = notices.map((h) => (
    <StatusRow
      key={h.serverId}
      ui={ui}
      icon={h.offline ? "WifiOff" : "ListFilter"}
      label={h.label}
      detail={h.offline ? t("offline") : undefined}
      clear={host ? t("allHosts") : undefined}
      onPress={host ? () => void view.change({ host: "" }) : undefined}
    />
  ));
  const empty = ({ inbox: "empty", running: "idle", later: "none", done: "first" } as const)[lane];
  const cleanInbox =
    empty === "empty" &&
    !host &&
    !trouble &&
    b.hosts.length > 0 &&
    !notices.length &&
    !b.loading;
  const hasOtherWork = grouped.some((g) => g.key === "running" || g.key === "later");
  const hasFinished = grouped.some((g) => g.key === "done");
  const mount = useSyncExternalStore(header.subscribe, header.get);
  const controls = useRef<View>(null);
  // Desktop chrome uses a 26px button with its center 22px from the edge.
  const { controller } = hints;
  const selected = display || !!host || helpers;
  const displayLabel = t("display"),
    displayHint = t("displayHint"),
    aside = t("aside");
  const actions = useMemo(() => {
    const headerUI = ui.compact ? ui : { ...ui, hit: 26 };
    return (
      <Hints.Provider value={controller}>
        <View ref={controls} style={{ flexDirection: "row", gap: 2 }}>
          <Action
            ui={headerUI}
            label={displayLabel}
            hint={{ title: displayHint }}
            icon="Settings2"
            selected={selected}
            onPress={() => showDisplay((open) => !open)}
          />
          <Action
            ui={headerUI}
            label={aside}
            hint={{ title: aside }}
            icon="ChevronsUp"
            onPress={exit}
          />
        </View>
      </Hints.Provider>
    );
  }, [ui, controller, displayLabel, displayHint, aside, selected, exit]);
  useLayoutEffect(() => {
    mount?.(actions);
  }, [mount, actions]);
  useLayoutEffect(() => {
    if (mount) return () => mount(null);
  }, [mount]);
  return (
    <SidebarFrame hints={hints} ui={ui}>
      {!mount && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingLeft: 8,
            marginRight: ui.compact ? 8 : 1,
            minHeight: ui.compact ? 44 : 28,
            marginBottom: 7,
          }}
        >
          <Icon icon={mark} size={ui.compact ? 20 : 16} color={c.foregroundMuted} />
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontSize: theme.fontSize?.base ?? 14,
              fontWeight: "400",
              color: c.foregroundMuted,
            }}
          >
            {t("brand")}
          </Text>
          {actions}
        </View>
      )}
      <View
        onLayout={(e) => {
          const { width } = e.nativeEvent.layout;
          if (width > 0) resize(width < 242 ? 12 : width < 280 ? 13 : 14);
        }}
        style={{
          flexDirection: "row",
          borderBottomWidth: 1,
          borderBottomColor: c.border,
        }}
      >
        {lanes.map((k) => (
          <LaneTab
            key={k}
            ui={ui}
            label={t(k)}
            selected={lane === k}
            fontSize={tabSize}
            count={grouped.find((g) => g.key === k)?.items.length ?? 0}
            showCount={k !== "done"}
            loading={b.missing || b.loading}
            onPress={() => setLane(k)}
          />
        ))}
      </View>
      {hasStatus && (
        <View
          style={{
            marginTop: 8,
            backgroundColor: ui.statusTint,
            borderRadius: 6,
            maxHeight: hostRows.length > 1 ? "45%" : undefined,
          }}
        >
          {/* Only the offline list scrolls. Keep Retry and the chat list within reach. */}
          {hostRows.length > 1 ? (
            <ScrollView style={{ flexGrow: 0, maxHeight: 3 * ui.statusHeight }}>
              {hostRows}
            </ScrollView>
          ) : (
            hostRows
          )}
          {trouble && (
            <StatusRow
              ui={ui}
              icon="RefreshCw"
              label={t(b.unavailable ? "readError" : b.renewalFailed ? "writeError" : "check")}
              detail={t("retry")}
              onPress={b.retry}
            />
          )}
        </View>
      )}
      {b.missing ? null : b.loading ? (
        <ActivityIndicator style={{ marginTop: 28 }} color={c.foregroundMuted} />
      ) : (
        <ScrollView
          key={lane}
          onScroll={() => hints.controller.hide()}
          style={{ flex: 1, marginHorizontal: -8 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 8,
            paddingTop: hasStatus ? 8 : 12,
            paddingBottom: 20,
          }}
        >
          {groups.map(({ key, ...g }, groupIndex) => {
            const id = lane + ":" + options.grouping + ":" + key;
            return (
              <Section
                key={id}
                ctx={ctx}
                open={!folded.has(id)}
                toggle={() => toggleGroup(id)}
                groupIndex={groupIndex}
                {...g}
              />
            );
          })}
          {groups.length === 0 ? (
            <View style={{ alignItems: "center", gap: 9, paddingTop: 40 }}>
              {cleanInbox && hasFinished && !hasOtherWork ? (
                <Icon icon={restingMark} size={42} color={c.foregroundMuted} />
              ) : (
                <Icon name={glyphs[lane]} color={c.foregroundMuted} size={23} />
              )}
              <Text style={[ui.normal, { color: c.foregroundMuted, textAlign: "center" }]}>
                {allOffline
                  ? t("offline")
                  : cleanInbox && hasFinished && !hasOtherWork
                    ? t("caughtUp")
                    : t(empty)}
              </Text>
              {cleanInbox && !hasOtherWork && !hasFinished ? (
                <Text style={[ui.small, { textAlign: "center" }]}>{t("start")}</Text>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}
      {b.undo ? (
        <View
          style={{
            flexDirection: "row",
            gap: b.undo.childCount ? 4 : 7,
            alignItems: "center",
            alignSelf: "center",
            width: "100%",
            maxWidth: 350,
            backgroundColor: ui.rowHover,
            borderRadius: 7,
            marginVertical: 6,
            paddingLeft: 8,
            paddingRight: 4,
            paddingVertical: 3,
          }}
        >
          <Icon
            icon={
              glyphs[
                typeof b.undo.move === "number"
                  ? "later"
                  : b.undo.move === "done"
                    ? "done"
                    : "inbox"
              ]
            }
            size={21}
            color={c.foreground}
          />
          <View style={{ flex: 1, gap: 1 }} accessibilityLiveRegion="polite">
            <Text style={[ui.small, { color: c.foreground, fontWeight: "500" }]}>
              {t(
                typeof b.undo.move === "number"
                  ? "paused"
                  : b.undo.move === "done"
                    ? "saved"
                    : "updated",
              )}
            </Text>
            {typeof b.undo.move === "number" ? (
              <Text style={ui.small}>{when(b.undo.move, b.now, t)}</Text>
            ) : null}
            {b.undo.childCount > 0 && (
              <Text style={ui.small}>{t("subagents", { count: b.undo.childCount })}</Text>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("undo")}
            disabled={b.saving}
            onPress={() => void b.restore()}
            style={({ pressed }) => ({
              minHeight: ui.compact ? 44 : 28,
              paddingHorizontal: 9,
              borderRadius: 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              backgroundColor: pressed ? ui.rowPressed : "transparent",
            })}
          >
            <Icon name="Undo2" size={13} color={c.foreground} />
            <Text style={[ui.small, { color: c.foreground, fontWeight: "600" }]}>{t("undo")}</Text>
          </Pressable>
        </View>
      ) : null}
      {display && (
        <DisplayMenu
          controls={controls}
          inHeader={!!mount}
          ui={ui}
          b={b}
          view={view}
          close={() => showDisplay(false)}
        />
      )}
    </SidebarFrame>
  );
}
