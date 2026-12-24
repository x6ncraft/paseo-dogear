import { useRef, useState, type RefObject } from "react";
import { Pressable, Text, View } from "react-native";
import {
  useWorkspace,
  useAgent,
  type AgentRef,
  type PluginSidebarViewProps,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { Icon, ProjectIcon, ProviderIcon } from "@getpaseo/plugin/client/ui";
import { isError, type Lane } from "../shared/state";
import { Action, Snooze, type UI } from "./controls";
import { DecisionSheet, Decisions } from "./menu";
import { foldedClock } from "./brand";
import { elapsed, when } from "./i18n";
import type { Agent, Board } from "./data";
import { useDrag } from "./web";

type Context = Pick<PluginSidebarViewProps, "active" | "navigation"> & {
  ui: UI;
  b: Board;
  lane: Lane;
  manual: boolean;
  narrow: boolean;
  list: readonly AgentRef[];
};
interface GroupProps {
  ctx: Context;
  rows: readonly AgentRef[];
  workspace: WorkspaceRef;
  grouped: boolean;
}

export function Section({ ctx, rows, workspace, grouped }: GroupProps) {
  const { ui, b } = ctx,
    { c } = ui;
  const w = useWorkspace(workspace);
  const [open, setOpen] = useState(true);
  const [hover, setHover] = useState(false);
  const source = useRef<string | null>(null);
  const project = w?.project;
  const label = project ? w.projectDisplayName || project.id : b.t("noProject");
  return (
    <View>
      {grouped && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={b.t(open ? "hide" : "show")}
          accessibilityState={{ expanded: open }}
          onHoverIn={() => setHover(true)}
          onHoverOut={() => setHover(false)}
          onPress={() => setOpen(!open)}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            minHeight: ui.compact ? 44 : 30,
            marginTop: 5,
            paddingLeft: 3,
            paddingRight: 9,
            borderRadius: 5,
            backgroundColor: pressed ? ui.rowPressed : hover ? ui.rowHover : "transparent",
          })}
        >
          <Icon name={open ? "ChevronDown" : "ChevronRight"} size={14} color={c.foregroundMuted} />
          {project ? (
            <ProjectIcon project={project} size={14} displayName={label} />
          ) : (
            <Icon name="Folder" size={14} color={c.foregroundMuted} />
          )}
          <Text numberOfLines={1} style={[ui.normal, { flex: 1, minWidth: 0, fontWeight: "600" }]}>
            {label}
          </Text>
          <Text style={[ui.small, { fontVariant: ["tabular-nums"] }]}>{rows.length}</Text>
        </Pressable>
      )}
      {(!grouped || open) &&
        rows.map((r, index) => <Chat key={r.key} {...{ ctx, rows, index, source }} />)}
    </View>
  );
}

type ChatProps = Pick<GroupProps, "ctx" | "rows"> & {
  index: number;
  source: RefObject<string | null>;
};
function Chat(props: ChatProps) {
  const a = useAgent(props.rows[props.index]);
  return a ? <ChatBody a={a} {...props} /> : null;
}
function ChatBody({ a, ctx, rows, index, source }: ChatProps & { a: Agent }) {
  const { ui, b, active, navigation, lane } = ctx,
    { c } = ui,
    { t } = b;
  const r = a.ref;
  const [picker, show] = useState<"time" | "order" | "sheet" | null>(null);
  const [hover, setHover] = useState(false),
    [focused, setFocused] = useState(false);
  const manual = ctx.manual && rows.length > 1;
  const order = (from: number, to: number) => void b.saveOrder(ctx.list, rows, from, to);
  const drag = useDrag(source, r.key, manual && !ui.compact && !b.saving, (src, after) => {
    const from = rows.findIndex((x) => x.key === src);
    if (from >= 0) order(from, index + Number(after) - Number(from < index));
  });
  const selected = active.agent?.key === r.key;
  const sortable = manual
    ? { index, count: rows.length, move: (to: number) => order(index, to) }
    : undefined;
  const w = useWorkspace(a.workspace);
  const approval = a.attentionReason === "permission",
    error = isError(a) && lane === "inbox";
  const title = a.title?.trim() || t("untitled");
  const tone = approval ? c.statusWarning : error ? c.statusDanger : c.foregroundMuted;
  const hint = approval
    ? t("approve")
    : error
      ? t("failed")
      : lane === "later"
        ? when(b.deadline(r), b.now, t)
        : elapsed(a.lastActivityAt, b.now, t);
  const markable = !approval && lane !== "running";
  const reveal = hover || focused || picker || selected;
  const [pressed, setPressed] = useState(false);
  const close = () => show(null);
  const context = [w?.name || w?.title, b.hosts.length > 1 ? b.hostName(r.hostId) : null]
    .filter(Boolean)
    .join(" · ");
  const model = a.model || a.provider;
  return (
    <View ref={drag.row}>
      {drag.line && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            height: 2,
            left: 2,
            right: 2,
            [drag.line]: 0,
            zIndex: 2,
            backgroundColor: c.foreground,
            borderRadius: 1,
          }}
        />
      )}
      <View
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            minHeight: ui.compact ? 53 : 43,
            borderRadius: 6,
            paddingRight: 2,
            backgroundColor: pressed
              ? ui.rowPressed
              : selected
                ? ui.rowSelected
                : hover || picker
                  ? ui.rowHover
                  : "transparent",
          }}
        >
          {sortable && !ui.compact && (
            <Pressable
              ref={drag.grip}
              accessibilityRole="button"
              accessibilityLabel={t("reorder") + " · " + title}
              accessibilityHint={t("actions")}
              disabled={b.saving}
              onPress={() => show(picker === "order" ? null : "order")}
              style={{ width: 21, height: 32, alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="GripVertical" size={14} color={c.foregroundMuted} />
            </Pressable>
          )}
          <Pressable
            style={{
              flex: 1,
              minWidth: 0,
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              paddingVertical: ui.compact ? 7 : 4,
              paddingLeft: sortable && !ui.compact ? 1 : 8,
              paddingRight: 4,
              minHeight: ui.compact ? 48 : 42,
            }}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityState={{ selected }}
            onPress={() => navigation.openAgent(r)}
          >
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
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text
                numberOfLines={ui.compact ? 2 : 1}
                style={[ui.normal, { fontWeight: selected || approval || error ? "600" : "500" }]}
              >
                {title}
              </Text>
              {ctx.narrow && (
                <Text numberOfLines={1} style={ui.small}>
                  {context}
                </Text>
              )}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Text numberOfLines={1} style={[ui.small, { flex: 1, minWidth: 0 }]}>
                  {ctx.narrow ? model : [context, model].filter(Boolean).join(" · ")}
                </Text>
                <Text numberOfLines={1} style={[ui.small, { color: tone, maxWidth: "49%" }]}>
                  {hint}
                </Text>
              </View>
            </View>
          </Pressable>
          {ui.compact
            ? (markable || sortable) && (
                <Action
                  ui={ui}
                  icon="Ellipsis"
                  label={t("actions") + " · " + title}
                  onPress={() => show("sheet")}
                />
              )
            : markable &&
              reveal && (
                <>
                  {lane !== "done" && (
                    <Action
                      ui={ui}
                      icon={foldedClock}
                      hint={{ title: t("snooze"), detail: t("foldHint") }}
                      label={t("snooze") + " · " + title}
                      selected={picker === "time"}
                      onPress={() => show(picker === "time" ? null : "time")}
                    />
                  )}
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
                </>
              )}
        </View>
        {picker === "sheet" && (markable || sortable) && (
          <DecisionSheet
            {...{ title, ui, b, lane, close, sortable, markable }}
            move={(target) => b.move([r], target)}
          />
        )}
        {picker === "order" && sortable && (
          <Decisions
            {...{ ui, b, lane, close, sortable }}
            markable={false}
            move={(target) => b.move([r], target)}
          />
        )}
        {picker === "time" && markable && (
          <Snooze
            ui={ui}
            t={t}
            pick={(ms) => {
              close();
              void b.move([r], ms);
            }}
            cancel={close}
          />
        )}
      </View>
    </View>
  );
}
