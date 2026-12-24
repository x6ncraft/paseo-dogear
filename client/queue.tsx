import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import {
  useAgents,
  useWorkspaces,
  useSettings,
  type PluginSidebarViewProps,
} from "@getpaseo/plugin/client";
import { Icon, Modal, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { lanes, type Lane } from "../shared/state";
import { useBoard, visible, urgent, type Agent } from "./data";
import { Action, Choice, glyphs, palette } from "./controls";
import { mark, restingMark, receipt, restingReceipt } from "./brand";
import { useHints, SidebarFrame } from "./hints";
import { when } from "./i18n";
import { workspaceVisibility } from "../shared/board";
import { Folder, type RowData } from "./rows";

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
  const visibility = useSettings(workspaceVisibility);
  const toast = useToast();
  const hideEmpty = visibility.status === "ready" ? visibility.values[lane] : true;
  async function toggleEmpty() {
    if (visibility.status !== "ready" || visibility.saving) return;
    const ok = await visibility.save(
      { ...visibility.values, [lane]: !hideEmpty },
      visibility.revision,
    );
    if (!ok) {
      toast.error(t("viewError"));
      await visibility.reload();
    }
  }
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
  // Join the active tab's ordered refs to workspaces by their cross-host keys.
  const list = grouped.find((g) => g.key === lane)?.items ?? [];
  const ranks = new Map(list.map((ref, i) => [ref.key, i]));
  const byFolder = useAgents({
    where: (a) => ranks.has(a.ref.key),
    groupBy: (a) => a.workspace.key,
    orderBy: (a, b) => (ranks.get(a.ref.key) ?? 0) - (ranks.get(b.ref.key) ?? 0),
  });
  const approvals = useAgents({
    where: (a) => ranks.has(a.ref.key) && a.attentionReason === "permission",
  });
  const blocked = new Set(approvals.map((r) => r.key));
  const folders = new Map(byFolder.map((g) => [g.key, g.items]));
  const tree = hideEmpty ? workspaces.filter((w) => folders.has(w.key)) : workspaces;
  const ctx = { ui, b, active, navigation };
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
  const chooseLane = (key: Lane) => {
    setLane(key);
    showFilters(false);
  };
  const options = filters ? (
    <View style={{ padding: 5, gap: 2 }}>
      <Text style={[ui.small, { paddingHorizontal: 8, paddingTop: 3, fontWeight: "600" }]}>
        {t(lane)}
      </Text>
      {visibility.status === "ready" ? (
        <Choice
          ui={ui}
          toggle
          selected={hideEmpty}
          disabled={visibility.saving}
          icon="Folders"
          text={t("hideEmpty")}
          onPress={() => void toggleEmpty()}
        />
      ) : visibility.status === "loading" ? (
        <ActivityIndicator color={c.foregroundMuted} />
      ) : (
        <Choice
          ui={ui}
          icon="RefreshCw"
          text={t("retry")}
          onPress={() => void visibility.reload()}
        />
      )}
      <Choice
        ui={ui}
        toggle
        text={t("helpers")}
        icon="GitFork"
        selected={helpers}
        onPress={() => showHelpers(!helpers)}
      />
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 3 }} />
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
    </View>
  ) : null;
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
      {filters ? (
        ui.compact ? (
          <Modal open title={t("filters")} onOpenChange={showFilters}>
            <Modal.Content contentContainerStyle={{ padding: 10 }}>{options}</Modal.Content>
          </Modal>
        ) : (
          <ScrollView
            style={{
              maxHeight: "52%",
              flexGrow: 0,
              backgroundColor: c.surface0,
              borderRadius: 9,
              marginVertical: 4,
              borderColor: c.border,
              borderWidth: 1,
            }}
          >
            {options}
          </ScrollView>
        )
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
          key={lane}
          onScroll={() => hints.controller.hide()}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: 6, paddingBottom: 20 }}
        >
          {tree.map((r) => {
            const rows: RowData[] = (folders.get(r.key) ?? []).map((ref) => ({
              ref,
              lane,
              approval: blocked.has(ref.key),
            }));
            const key = lane + "/" + r.key;
            const open = rows.length > 0 && (expanded[key] ?? true);
            return (
              <Folder
                key={key}
                ctx={ctx}
                reference={r}
                rows={rows}
                expanded={open}
                toggle={() => {
                  if (rows.length) expand((prev) => ({ ...prev, [key]: !open }));
                }}
              />
            );
          })}
          {tree.length === 0 ? (
            <View style={{ alignItems: "center", gap: 9, paddingTop: 40 }}>
              {cleanInbox ? (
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
            backgroundColor: c.surface0,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: c.border,
            marginVertical: 6,
            paddingLeft: 10,
            paddingRight: 4,
            paddingVertical: 4,
          }}
        >
          <Icon
            icon={b.undo.move === "done" ? restingReceipt : receipt}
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
              backgroundColor: pressed ? c.surface2 : c.surface1,
            })}
          >
            <Icon name="Undo2" size={13} color={c.foreground} />
            <Text style={[ui.small, { color: c.foreground, fontWeight: "600" }]}>{t("undo")}</Text>
          </Pressable>
        </View>
      ) : null}
    </SidebarFrame>
  );
}
