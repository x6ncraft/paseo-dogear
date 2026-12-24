import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { lanes, type Lane } from "../shared/state";
import { useBoard, useListing } from "./data";
import { Action, Choice, glyphs, palette } from "./controls";
import { mark, restingMark } from "./brand";
import type { HeaderSlot } from "./header";
import { Hints, useHints, SidebarFrame } from "./hints";
import { when } from "./i18n";
import type { DragSource } from "./web";
import { Section } from "./rows";
import { DisplayMenu } from "./menu";

export function Queue({
  active,
  navigation,
  theme,
  layout,
  exit,
  header,
}: PluginSidebarViewProps & { header: HeaderSlot; exit: () => void }) {
  const ui = palette(theme, layout.compact || layout.platform !== "web");
  const { c } = ui;
  const b = useBoard(),
    { t } = b;
  const [lane, setLane] = useState<Lane>("inbox");
  const view = useListing(b, lane);
  const { options, grouped, groups, keys, arrange } = view;
  const { host, helpers } = options;
  const [width, resize] = useState(320);
  const narrow = width < 25 * (ui.small.fontSize ?? 11);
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
    narrow,
    active,
    navigation,
    manual: options.sort === "manual",
  };
  const [display, showDisplay] = useState(false);
  const hints = useHints();
  const trouble = b.unavailable || b.failed;
  const disconnected = b.hosts.filter(
    (h) => h.status !== "online" && (!host || host === h.serverId),
  );
  const empty = ({ inbox: "empty", running: "idle", later: "none", done: "first" } as const)[lane];
  const cleanInbox =
    empty === "empty" &&
    !host &&
    !trouble &&
    b.hosts.length > 0 &&
    !disconnected.length &&
    !b.loading;
  const hasOtherWork = grouped.some((g) => g.key === "running" || g.key === "later");
  const hasFinished = grouped.some((g) => g.key === "done");
  const mount = useSyncExternalStore(header.subscribe, header.get);
  const controls = useRef<View>(null);
  const actions = (
    <Hints.Provider value={hints.controller}>
      <View ref={controls} style={{ flexDirection: "row", gap: 2 }}>
        <Action
          ui={ui}
          label={t("display")}
          hint={{ title: t("displayHint") }}
          icon="Settings2"
          selected={display || !!host || helpers}
          onPress={() => showDisplay(!display)}
        />
        <Action
          ui={ui}
          label={t("aside")}
          hint={{ title: t("aside") }}
          icon="ChevronsUp"
          onPress={exit}
        />
      </View>
    </Hints.Provider>
  );
  useLayoutEffect(() => {
    if (!mount) return;
    mount(actions);
    return () => mount(null);
  }, [mount, actions]);
  return (
    <SidebarFrame hints={hints} ui={ui}>
      {!mount && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 8,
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
        onLayout={(e) => resize(e.nativeEvent.layout.width)}
        style={{
          flexDirection: "row",
          marginTop: 5,
          borderBottomWidth: 1,
          borderBottomColor: c.border,
        }}
      >
        {lanes.map((k) => {
          const selected = lane === k;
          const count = grouped.find((g) => g.key === k)?.items.length ?? 0;
          const color = selected ? c.foreground : c.foregroundMuted;
          return (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t(k) + " · " + count}
              onPress={() => setLane(k)}
              style={({ pressed }) => ({
                alignItems: "center",
                gap: 3,
                flex: 1,
                paddingVertical: 7,
                borderBottomWidth: 2,
                backgroundColor: pressed ? ui.rowPressed : "transparent",
                borderBottomColor: selected ? c.foreground : "transparent",
              })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon name={glyphs[k]} size={14} color={color} />
                <Text
                  style={[ui.normal, { fontWeight: "600", color, fontVariant: ["tabular-nums"] }]}
                >
                  {b.unavailable || b.loading ? "–" : count}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[ui.small, { color, fontWeight: selected ? "600" : "400" }]}
              >
                {t(k)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {host ? (
        <Choice
          ui={ui}
          text={b.hostName(host)}
          icon="X"
          onPress={() => void view.change({ host: "" })}
        />
      ) : null}
      {disconnected.map((h) => (
        <Text
          key={h.serverId}
          numberOfLines={1}
          style={[ui.small, { padding: 5, color: c.statusWarning }]}
        >
          {h.label} · {t("offline")}
        </Text>
      ))}
      {trouble ? (
        <Choice
          ui={ui}
          icon="RefreshCw"
          text={b.unavailable ? t("readError") : t("check")}
          detail={t("retry")}
          onPress={b.retry}
        />
      ) : null}
      {b.unavailable ? null : b.loading ? (
        <ActivityIndicator style={{ marginTop: 28 }} color={c.foregroundMuted} />
      ) : (
        <ScrollView
          key={lane}
          onScroll={() => hints.controller.hide()}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: 6, paddingBottom: 20 }}
        >
          {groups.map(({ key, ...g }, groupIndex) => (
            <Section
              key={lane + ":" + options.grouping + ":" + key}
              ctx={ctx}
              groupIndex={groupIndex}
              {...g}
            />
          ))}
          {groups.length === 0 ? (
            <View style={{ alignItems: "center", gap: 9, paddingTop: 40 }}>
              {cleanInbox && hasFinished && !hasOtherWork ? (
                <Icon icon={restingMark} size={42} color={c.foregroundMuted} />
              ) : (
                <Icon name={glyphs[lane]} color={c.foregroundMuted} size={23} />
              )}
              <Text style={[ui.normal, { color: c.foregroundMuted, textAlign: "center" }]}>
                {disconnected.length === b.hosts.length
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
            gap: 7,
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
