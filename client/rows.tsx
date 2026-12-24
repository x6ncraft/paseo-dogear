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
import { Action, Choice, glyphs, Snooze, type UI } from "./controls";
import { foldedClock } from "./brand";
import { elapsed, when } from "./i18n";
import type { Board } from "./data";

export type Context = Pick<PluginSidebarViewProps, "active" | "navigation"> & { ui: UI; b: Board };
export type RowData = { ref: AgentRef; lane: Lane; approval?: boolean };

export function Chat({
  row,
  ctx,
  nested = false,
}: {
  row: RowData;
  ctx: Context;
  nested?: boolean;
}) {
  const { ref: r, lane } = row;
  const { ui, b, active, navigation } = ctx;
  const { c } = ui;
  const { t } = b;
  const a = useAgent(r);
  const w = useWorkspace(a?.workspace ?? "");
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
  const sub = [
    nested ? null : w?.title || w?.name,
    nested ? a.model : b.hosts.length > 1 ? b.hostName(r.hostId) : w?.projectDisplayName,
  ]
    .filter(Boolean)
    .join(" · ");
  const markable = !approval && lane !== "running";
  const reveal = ui.compact || hover || focused || picker || selected;
  return (
    <View
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      style={{
        marginLeft: nested ? 14 : 0,
        marginVertical: 1,
        backgroundColor: selected ? c.surface2 : hover || picker ? c.surface1 : "transparent",
        borderRadius: 9,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingRight: 4,
          minHeight: ui.compact ? 58 : 49,
        }}
      >
        {selected ? (
          <View
            style={{
              position: "absolute",
              left: 0,
              height: 21,
              width: 3,
              backgroundColor: c.accent,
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
            paddingLeft: 9,
            paddingRight: 3,
            paddingVertical: 7,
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
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              numberOfLines={2}
              style={[ui.normal, { fontWeight: selected || approval || error ? "600" : "500" }]}
            >
              {title}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              {nested ? <Icon name={glyphs[lane]} size={11} color={ui.tones[lane]} /> : null}
              <Text numberOfLines={1} style={[ui.small, { flexShrink: 1 }]}>
                {sub || t(lane)}
              </Text>
              {reveal || approval || error || lane === "later" ? (
                <Text numberOfLines={1} style={[ui.small, { color: tone }]}>
                  {hint}
                </Text>
              ) : null}
            </View>
          </View>
        </Pressable>
        {markable && reveal ? (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {lane !== "done" ? (
              <Action
                ui={ui}
                icon={foldedClock}
                hint={{ title: t("foldTitle"), detail: t("foldHint") }}
                label={t("snooze") + " · " + title}
                selected={picker}
                onPress={() => show(!picker)}
              />
            ) : null}
            {lane === "inbox" ? (
              <Action
                ui={ui}
                icon="CircleCheck"
                hint={{ title: t("finishTitle"), detail: t("finishHint") }}
                label={t("doneAction") + " · " + title}
                color={c.statusSuccess}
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
        ) : !reveal && !approval && !error && lane !== "later" ? (
          <Text style={[ui.small, { paddingRight: 5 }]}>{hint}</Text>
        ) : null}
      </View>
      {picker && markable ? (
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
  const { b, ui, active, navigation } = ctx;
  const { t } = b;
  const { c } = ui;
  const workspace = useWorkspace(reference);
  const [mode, setMode] = useState<"menu" | "snooze" | null>(null);
  if (!workspace) return null;
  const name = workspace.title || workspace.name;
  const activeWorkspace = active.workspace?.key === reference.key;
  const count = rows.filter((r) => r.lane === "inbox").length;
  const pending = rows.filter((r) => r.lane === "inbox" && !r.approval).map((r) => r.ref);
  const live = rows.filter((r) => r.lane === "running").length;
  return (
    <View style={{ marginVertical: 1 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: ui.compact ? 52 : 45,
          borderRadius: 8,
          paddingHorizontal: 2,
          backgroundColor: activeWorkspace ? c.surface2 : "transparent",
        }}
      >
        <Action
          ui={ui}
          small
          icon={expanded ? "ChevronDown" : "ChevronRight"}
          label={(expanded ? t("hide") : t("show")) + " · " + name}
          hint={{ title: expanded ? t("hide") : t("show") }}
          disabled={!rows.length}
          onPress={toggle}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={name}
          onPress={() => navigation.openWorkspace(reference)}
          style={{ flex: 1, paddingVertical: 6, paddingHorizontal: 3, gap: 1 }}
        >
          <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
            <Text numberOfLines={1} style={[ui.normal, { flexShrink: 1, fontWeight: "600" }]}>
              {name}
            </Text>
            {workspace.pinnedAt ? <Icon name="Pin" size={11} color={c.foregroundMuted} /> : null}
          </View>
          <Text numberOfLines={1} style={ui.small}>
            {[workspace.projectDisplayName, b.hostName(reference.hostId)]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </Pressable>
        {live > 0 ? <Icon name="Activity" size={13} color={c.statusSuccess} /> : null}
        {count > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("review") + " · " + name}
            onPress={toggle}
            style={{
              marginLeft: 5,
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 6,
              backgroundColor: c.surface1,
            }}
          >
            <Text style={[ui.small, { color: c.foreground, fontWeight: "600" }]}>{count}</Text>
          </Pressable>
        ) : null}
        {pending.length > 0 ? (
          <Action
            ui={ui}
            icon="Ellipsis"
            hint={{ title: t("batchHint") }}
            label={t("queue") + " · " + name}
            onPress={() => setMode(mode ? null : "menu")}
          />
        ) : null}
      </View>
      {mode && pending.length ? (
        <View
          style={{ marginHorizontal: 4, backgroundColor: c.surface1, borderRadius: 8, padding: 5 }}
        >
          {mode === "menu" ? (
            <>
              <Choice
                ui={ui}
                text={t("snoozeSet") + " (" + pending.length + ")"}
                icon="Clock3"
                onPress={() => setMode("snooze")}
              />
              <Choice
                ui={ui}
                text={t("finishSet") + " (" + pending.length + ")"}
                icon="Check"
                onPress={() => {
                  setMode(null);
                  void b.move(pending, "done");
                }}
              />
              <Choice ui={ui} text={t("cancel")} icon="X" onPress={() => setMode(null)} />
            </>
          ) : (
            <Snooze
              ui={ui}
              t={t}
              cancel={() => setMode(null)}
              pick={(ms) => {
                setMode(null);
                void b.move(pending, ms);
              }}
            />
          )}
        </View>
      ) : null}
      {expanded ? rows.map((row) => <Chat key={row.ref.key} ctx={ctx} row={row} nested />) : null}
    </View>
  );
}
