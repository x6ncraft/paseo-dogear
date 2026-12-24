import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { lanes, type Lane } from "../shared/state";
import { useBoard, useListing } from "./data";
import { Action, Choice, glyphs, palette } from "./controls";
import { mark, restingMark } from "./brand";
import { useHints, SidebarFrame } from "./hints";
import { when } from "./i18n";
import { Section } from "./rows";
import { DisplayMenu } from "./menu";

export function Queue({
  active,
  navigation,
  theme,
  layout,
  exit,
}: PluginSidebarViewProps & { exit: () => void }) {
  const ui = palette(theme, layout.compact || layout.platform !== "web");
  const { c } = ui;
  const b = useBoard(),
    { t } = b;
  const [lane, setLane] = useState<Lane>("inbox");
  const view = useListing(b, lane);
  const { options, grouped, groups, list } = view;
  const { host, helpers } = options;
  const [width, resize] = useState(320);
  const narrow = width < 25 * (ui.small.fontSize ?? 11);
  const ctx = { ui, b, lane, list, narrow, active, navigation, manual: options.sort === "manual" };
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
  return (
    <SidebarFrame hints={hints} ui={ui}>
      <View
        onLayout={(e) => resize(e.nativeEvent.layout.width)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          marginBottom: 7,
          paddingLeft: 6,
        }}
      >
        <Icon icon={mark} size={21} color={c.foreground} />
        <Text
          numberOfLines={1}
          style={[
            ui.normal,
            {
              flex: 1,
              letterSpacing: -0.2,
              fontWeight: "600",
              fontSize: theme.fontSize?.base ?? 14,
            },
          ]}
        >
          {t("brand")}
        </Text>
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
          caption={t("back")}
          hint={{ title: t("aside") }}
          icon="ChevronsLeft"
          onPress={exit}
        />
      </View>
      <View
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
          {Array.from(groups, ([key, g]) => (
            <Section
              key={lane + ":" + options.grouping + ":" + key}
              ctx={ctx}
              grouped={options.grouping === "byProject"}
              {...g}
            />
          ))}
          {groups.size === 0 ? (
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
      {display && <DisplayMenu ui={ui} b={b} view={view} close={() => showDisplay(false)} />}
    </SidebarFrame>
  );
}
