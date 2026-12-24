import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useAgents, useWorkspaces, type PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { lanes, type Lane } from "../shared/state";
import { useBoard, visible, urgent, type Agent } from "./data";
import { Action, Choice, glyphs, palette } from "./controls";
import { mark, restingMark } from "./brand";
import { useHints, SidebarFrame } from "./hints";
import { when } from "./i18n";
import { Chat, Folder, type RowData } from "./rows";

export function Queue({
  active,
  navigation,
  theme,
  layout,
  exit,
}: PluginSidebarViewProps & { exit: () => void }) {
  const ui = palette(theme, layout.compact);
  const { c } = ui;
  const b = useBoard(),
    { t } = b;
  const [lane, setLane] = useState<Lane>("inbox");
  const [spaces, setSpaces] = useState(false);
  const [host, setHost] = useState("");
  const [helpers, showHelpers] = useState(false);
  const [filters, showFilters] = useState(false);
  const hints = useHints();
  const [expanded, expand] = useState<Record<string, boolean>>({});
  const workspaces = useWorkspaces({
    hosts: host ? [host] : undefined,
    where: (w) => !w.background && !w.archivingAt,
    orderBy: (a, b) =>
      (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? "") ||
      (b.lastPromptAt ?? "").localeCompare(a.lastPromptAt ?? ""),
  });
  const keys = new Set(workspaces.map((w) => w.key));
  const where = (a: Agent) => visible(a, helpers) && keys.has(a.workspace.key);
  const grouped = useAgents({
    where,
    groupBy: (a) => b.lane(a),
    orderBy: (a, z) =>
      Number(urgent(z)) - Number(urgent(a)) ||
      (b.lane(a) === "later" && b.lane(z) === "later"
        ? b.deadline(a.ref) - b.deadline(z.ref)
        : z.lastActivityAt.localeCompare(a.lastActivityAt)),
  });
  const byFolder = useAgents({
    where,
    groupBy: (a) => a.workspace.key,
    orderBy: ["lastActivityAt", "desc"],
  });
  const approvals = useAgents({ where: (a) => where(a) && a.attentionReason === "permission" });
  const blocked = new Set(approvals.map((r) => r.key));
  const phases = new Map<string, Lane>();
  for (const group of grouped)
    for (const ref of group.items) phases.set(ref.key, group.key as Lane);
  const folders = new Map(byFolder.map((g) => [g.key, g.items]));
  const list = grouped.find((g) => g.key === lane)?.items ?? [];
  const ctx = { ui, b, active, navigation };
  const trouble = b.unavailable || b.failed;
  const disconnected = b.hosts.filter(
    (h) => h.status !== "online" && (!host || host === h.serverId),
  );
  const empty = spaces
    ? "noSpaces"
    : ({ inbox: "empty", running: "idle", later: "none", done: "first" } as const)[lane];
  const cleanInbox =
    empty === "empty" &&
    !host &&
    !trouble &&
    b.hosts.length > 0 &&
    !disconnected.length &&
    !b.loading;
  const hasOtherWork = grouped.some((g) => g.key === "running" || g.key === "later");
  const hasFinished = grouped.some((g) => g.key === "done");
  const chooseLane = (key: Lane) => {
    setLane(key);
    setSpaces(false);
    showFilters(false);
  };
  return (
    <SidebarFrame hints={hints} ui={ui}>
      <View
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
          label={t("filters")}
          hint={{ title: t("filterHint") }}
          icon="ListFilter"
          selected={filters || !!host || helpers}
          onPress={() => showFilters(!filters)}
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
      {filters ? (
        <ScrollView
          style={{
            maxHeight: 220,
            flexGrow: 0,
            backgroundColor: c.surface1,
            borderRadius: 9,
            marginBottom: 6,
          }}
          contentContainerStyle={{ padding: 5 }}
        >
          <Choice
            ui={ui}
            text={t("allHosts")}
            icon="Layers"
            selected={!host}
            onPress={() => {
              setHost("");
              showFilters(false);
            }}
          />
          {b.hosts.map((h) => (
            <Choice
              key={h.serverId}
              ui={ui}
              text={h.label}
              icon="Monitor"
              detail={h.status === "online" ? undefined : t("offline")}
              selected={host === h.serverId}
              onPress={() => {
                setHost(h.serverId);
                showFilters(false);
              }}
            />
          ))}
          <Choice
            ui={ui}
            text={t("helpers")}
            icon="GitFork"
            selected={helpers}
            onPress={() => showHelpers(!helpers)}
          />
        </ScrollView>
      ) : null}
      <View
        style={{
          flexDirection: "row",
          backgroundColor: c.surface1,
          borderRadius: 9,
          padding: 3,
          gap: 2,
        }}
      >
        {(["chats", "spaces"] as const).map((k) => {
          const selected = spaces === (k === "spaces");
          return (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityLabel={t(k)}
              accessibilityState={{ selected }}
              onPress={() => {
                setSpaces(k === "spaces");
                showFilters(false);
              }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: ui.compact ? 33 : 28,
                justifyContent: "center",
                alignItems: "center",
                borderRadius: 7,
                borderWidth: 1,
                backgroundColor: selected ? c.surface0 : pressed ? c.surface2 : "transparent",
                borderColor: selected ? c.border : "transparent",
              })}
            >
              <Text
                style={[
                  ui.small,
                  {
                    color: selected ? c.foreground : c.foregroundMuted,
                    fontWeight: "600",
                    fontSize: theme.fontSize?.sm ?? 12,
                  },
                ]}
              >
                {t(k)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!spaces ? (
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
                onPress={() => chooseLane(k)}
                style={({ pressed }) => ({
                  alignItems: "center",
                  gap: 3,
                  flex: 1,
                  paddingVertical: 7,
                  borderBottomWidth: 2,
                  backgroundColor: pressed ? c.surface1 : "transparent",
                  borderBottomColor: selected ? c.foreground : "transparent",
                })}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <Icon
                    name={glyphs[k]}
                    size={14}
                    color={selected || count ? ui.tones[k] : c.foregroundMuted}
                  />
                  <Text
                    style={[ui.normal, { fontWeight: "600", color, fontVariant: ["tabular-nums"] }]}
                  >
                    {b.unavailable || b.loading ? "–" : count}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[ui.small, { color, fontWeight: selected ? "600" : "400" }]}
                >
                  {t(k)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {host && !filters ? (
        <Choice ui={ui} text={b.hostName(host)} icon="X" onPress={() => setHost("")} />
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
          key={spaces ? "spaces" : lane}
          onScroll={() => hints.controller.hide()}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: 6, paddingBottom: 20 }}
        >
          {spaces
            ? workspaces.map((r) => {
                const members: RowData[] = (folders.get(r.key) ?? []).map((ref) => ({
                  ref,
                  lane: phases.get(ref.key) ?? "inbox",
                  approval: blocked.has(ref.key),
                }));
                const open = expanded[r.key] ?? active.workspace?.key === r.key;
                return (
                  <Folder
                    key={r.key}
                    ctx={ctx}
                    reference={r}
                    rows={members}
                    expanded={open}
                    toggle={() => expand((prev) => ({ ...prev, [r.key]: !open }))}
                  />
                );
              })
            : list.map((ref) => <Chat key={ref.key} ctx={ctx} row={{ ref, lane }} />)}
          {(spaces ? workspaces : list).length === 0 ? (
            <View style={{ alignItems: "center", gap: 9, paddingTop: 40 }}>
              {cleanInbox ? (
                <Icon icon={restingMark} size={42} color={c.foregroundMuted} />
              ) : (
                <Icon
                  name={spaces ? "Folders" : glyphs[lane]}
                  color={c.foregroundMuted}
                  size={23}
                />
              )}
              <Text style={[ui.normal, { color: c.foregroundMuted, textAlign: "center" }]}>
                {disconnected.length === b.hosts.length
                  ? t("offline")
                  : cleanInbox && hasFinished && !hasOtherWork
                    ? t("caughtUp")
                    : t(empty)}
              </Text>
              {cleanInbox && (hasOtherWork || !hasFinished) ? (
                <Text style={[ui.small, { textAlign: "center" }]}>
                  {t(hasOtherWork ? "welcome" : "start")}
                </Text>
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
            backgroundColor: "#073F39",
            borderRadius: 12,
            borderWidth: 1,
            borderColor: "#31665B",
            marginVertical: 6,
            paddingLeft: 8,
            paddingRight: 5,
            paddingVertical: 4,
          }}
        >
          <Icon icon={b.undo.move === "done" ? restingMark : mark} size={25} />
          <Text
            accessibilityLiveRegion="polite"
            numberOfLines={2}
            style={[ui.small, { color: "#FFF6E4", fontWeight: "500", flex: 1 }]}
          >
            {typeof b.undo.move === "number"
              ? t("paused") + " " + when(b.undo.move, b.now, t)
              : t(b.undo.move === "done" ? "saved" : "updated")}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("undo")}
            disabled={b.saving}
            onPress={() => void b.restore()}
            style={({ pressed }) => ({
              minHeight: ui.compact ? 36 : 27,
              paddingHorizontal: 9,
              borderRadius: 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              backgroundColor: pressed ? "#D8EBDE" : "#FFF6E4",
            })}
          >
            <Icon name="Undo2" size={13} color="#073F39" />
            <Text style={[ui.small, { color: "#073F39", fontWeight: "600" }]}>{t("undo")}</Text>
          </Pressable>
        </View>
      ) : null}
    </SidebarFrame>
  );
}
