import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  useWorkspace,
  useAgent,
  type AgentRef,
  type PluginSidebarViewProps,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { Icon, ProviderIcon } from "@getpaseo/plugin/client/ui";
import { isError, type Lane } from "../shared/state";
import { Action, Snooze, type UI } from "./controls";
import { DecisionSheet, Decisions } from "./menu";
import { foldedClock } from "./brand";
import { elapsed, when } from "./i18n";
import type { Board, Move } from "./data";

export type Context = Pick<PluginSidebarViewProps, "active" | "navigation"> & { ui: UI; b: Board };
export type RowData = { ref: AgentRef; lane: Lane; approval?: boolean };

function Chat({ row, ctx }: { row: RowData; ctx: Context }) {
  const { ref: r, lane } = row;
  const { ui, b, active, navigation } = ctx;
  const { c } = ui;
  const { t } = b;
  const a = useAgent(r);
  const [picker, show] = useState(false);
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  if (!a) return null;
  const selected = active.agent?.key === r.key;
  const approval = a.attentionReason === "permission";
  const error = isError(a) && lane === "inbox";
  const title = a.title?.trim() || t("untitled");
  const tone = approval ? c.statusWarning : error ? c.statusDanger : c.foregroundMuted;
  const hint = approval
    ? t("approve")
    : error
      ? t("failed")
      : lane === "later"
        ? when(b.deadline(r), b.now, t)
        : elapsed(a.lastActivityAt, b.now, t);
  const sub = a.model ?? a.provider;
  const markable = !approval && lane !== "running";
  const reveal = ui.compact || hover || focused || picker || selected;
  return (
    <View
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      style={{
        marginLeft: 4,
        backgroundColor: hover || picker ? c.surface1 : "transparent",
        borderRadius: 5,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingRight: 2,
          minHeight: ui.compact ? 50 : 40,
        }}
      >
        {selected ? (
          <View
            style={{
              position: "absolute",
              left: 0,
              height: 18,
              width: 2,
              backgroundColor: c.foregroundMuted,
              borderRadius: 4,
            }}
          />
        ) : null}
        <Pressable
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: "row",
            gap: 8,
            alignItems: "center",
            paddingLeft: 7,
            paddingRight: 3,
            paddingVertical: ui.compact ? 5 : 3,
            opacity: pressed ? 0.65 : 1,
          })}
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityState={{ selected }}
          onPress={() => navigation.openAgent(r)}
        >
          <View style={{ width: 18, alignItems: "center", justifyContent: "center" }}>
            {approval || error ? (
              <Icon name={approval ? "ShieldAlert" : "CircleAlert"} size={16} color={tone} />
            ) : (
              <ProviderIcon
                provider={a.provider}
                hostId={r.hostId}
                size={16}
                color={selected ? c.foreground : c.foregroundMuted}
              />
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={ui.compact ? 2 : 1}
              style={[ui.normal, { fontWeight: selected || approval || error ? "600" : "500" }]}
            >
              {title}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Text numberOfLines={1} style={[ui.small, { flexShrink: 1 }]}>
                {sub || t(lane)}
              </Text>
              <Text numberOfLines={1} style={[ui.small, { color: tone }]}>
                {approval || error ? hint : "· " + hint}
              </Text>
            </View>
          </View>
        </Pressable>
        {markable && ui.compact ? (
          <Action
            ui={ui}
            icon="Ellipsis"
            label={t("actions") + " · " + title}
            onPress={() => show(true)}
          />
        ) : markable && reveal ? (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {lane !== "done" ? (
              <Action
                ui={ui}
                icon={foldedClock}
                hint={{ title: t("snooze"), detail: t("foldHint") }}
                label={t("snooze") + " · " + title}
                selected={picker}
                onPress={() => show(!picker)}
              />
            ) : null}
            {lane === "inbox" ? (
              <Action
                ui={ui}
                icon="CircleCheck"
                hint={{ title: t("doneAction"), detail: t("finishHint") }}
                label={t("doneAction") + " · " + title}
                disabled={b.saving}
                onPress={() => void b.move([r], "done")}
              />
            ) : (
              <Action
                ui={ui}
                icon="Undo2"
                hint={{ title: t("reopen"), detail: t("reopenHint") }}
                label={t("reopen") + " · " + title}
                disabled={b.saving}
                onPress={() => void b.move([r], "inbox")}
              />
            )}
          </View>
        ) : null}
      </View>
      {picker && markable && ui.compact ? (
        <DecisionSheet
          title={title}
          ui={ui}
          b={b}
          lane={lane}
          close={() => show(false)}
          move={(target) => b.move([r], target)}
        />
      ) : picker && markable ? (
        <Snooze
          ui={ui}
          t={t}
          pick={(ms) => {
            show(false);
            void b.move([r], ms);
          }}
          cancel={() => show(false)}
        />
      ) : null}
    </View>
  );
}

export function Folder({
  reference,
  ctx,
  rows,
  expanded,
  toggle,
}: {
  reference: WorkspaceRef;
  ctx: Context;
  rows: RowData[];
  expanded: boolean;
  toggle: () => void;
}) {
  const { b, ui, navigation } = ctx;
  const { t } = b;
  const { c } = ui;
  const workspace = useWorkspace(reference);
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState(false);
  if (!workspace) return null;
  const name = workspace.title || workspace.name;
  const count = rows.length;
  const pending = rows.filter((r) => r.lane === "inbox" && !r.approval).map((r) => r.ref);
  const actions = {
    ui,
    b,
    lane: "inbox" as const,
    count: pending.length,
    close: () => setMenu(false),
    openWorkspace: () => navigation.openWorkspace(reference),
    move: (target: Move) => b.move(pending, target),
  };
  const guide = ui.compact ? 16 : 12;
  return (
    <View style={{ marginBottom: expanded ? 5 : 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={name}
          accessibilityHint={count ? t(expanded ? "hide" : "show") : undefined}
          accessibilityState={{ expanded: count ? expanded : undefined, disabled: !count }}
          disabled={!count}
          onHoverIn={() => setHover(true)}
          onHoverOut={() => setHover(false)}
          onPress={() => {
            setMenu(false);
            toggle();
          }}
          style={({ pressed }) => ({
            flex: 1,
            minWidth: 0,
            minHeight: ui.compact ? 44 : 31,
            flexDirection: "row",
            alignItems: "center",
            borderRadius: 5,
            paddingRight: 5,
            backgroundColor: pressed || hover ? c.surface1 : "transparent",
          })}
        >
          <View style={{ width: guide * 2, alignItems: "center" }}>
            <Icon
              name={!count ? "Folder" : expanded ? "ChevronDown" : "ChevronRight"}
              size={ui.compact ? 16 : 14}
              color={hover ? c.foreground : c.foregroundMuted}
            />
          </View>
          <View
            style={{ flex: 1, minWidth: 0, flexDirection: "row", gap: 4, alignItems: "center" }}
          >
            <Text
              numberOfLines={1}
              style={[
                ui.normal,
                {
                  flexShrink: 1,
                  fontWeight: "600",
                  color: count ? c.foreground : c.foregroundMuted,
                },
              ]}
            >
              {name}
            </Text>
            {workspace.pinnedAt ? <Icon name="Pin" size={10} color={c.foregroundMuted} /> : null}
            {b.hosts.length > 1 ? (
              <Text
                numberOfLines={1}
                style={[ui.small, { maxWidth: "40%", flexShrink: 2, marginLeft: 3 }]}
              >
                {b.hostName(reference.hostId)}
              </Text>
            ) : null}
          </View>
          <Text style={[ui.small, { paddingLeft: 6, fontVariant: ["tabular-nums"] }]}>{count}</Text>
        </Pressable>
        <Action
          ui={ui}
          icon="Ellipsis"
          hint={{ title: t("workspaceActions") }}
          label={t("workspaceActions") + " · " + name}
          selected={menu}
          onPress={() => setMenu(!menu)}
        />
      </View>
      {menu ? (
        ui.compact ? (
          <DecisionSheet title={name} {...actions} />
        ) : (
          <View
            style={{
              marginLeft: guide,
              borderLeftWidth: 1,
              borderLeftColor: c.border,
              paddingLeft: 5,
            }}
          >
            <Decisions {...actions} />
          </View>
        )
      ) : null}
      {expanded ? (
        <View style={{ marginLeft: guide, borderLeftWidth: 1, borderLeftColor: c.border }}>
          {rows.map((row) => (
            <Chat key={row.ref.key} ctx={ctx} row={row} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
