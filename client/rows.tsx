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
import { DecisionSheet } from "./menu";
import { foldedClock } from "./brand";
import { elapsed, when } from "./i18n";
import type { Agent, Board } from "./data";
import { useDrag, type DragSource } from "./web";

type Context = Pick<PluginSidebarViewProps, "active" | "navigation"> & {
  ui: UI;
  b: Board;
  lane: Lane;
  manual: boolean;
  grouped: boolean;
  byWorkspace: boolean;
  narrow: boolean;
  keys: readonly string[];
  groupSource: RefObject<DragSource>;
  draggable: boolean;
  arrange: (from: number, to: number, rows?: readonly AgentRef[]) => Promise<void>;
};
interface GroupProps {
  ctx: Context;
  rows: readonly AgentRef[];
  workspace: WorkspaceRef;
  groupIndex: number;
}

function InsertionLine({ edge, color }: { edge: "top" | "bottom" | null; color: string }) {
  if (!edge) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        height: 2,
        left: 2,
        right: 2,
        [edge]: 0,
        zIndex: 2,
        backgroundColor: color,
        borderRadius: 1,
      }}
    />
  );
}

export function Section({ ctx, rows, workspace, groupIndex }: GroupProps) {
  const { ui, b, grouped } = ctx,
    { c } = ui;
  const w = useWorkspace(workspace);
  const [open, setOpen] = useState(true);
  const [hover, setHover] = useState(false);
  const source = useRef<DragSource>(null);
  const drag = useDrag(
    "group",
    ctx.groupSource,
    ctx.keys[groupIndex],
    grouped && ctx.draggable && ctx.keys.length > 1,
    (src, after) => {
      const from = ctx.keys.indexOf(src);
      if (from >= 0) void ctx.arrange(from, groupIndex + Number(after) - Number(from < groupIndex));
    },
    (delta) => void ctx.arrange(groupIndex, groupIndex + delta),
  );
  const project = w?.project;
  const projectLabel = project ? w.projectDisplayName || project.id : b.t("noProject");
  const label = ctx.byWorkspace ? w?.title || w?.name || workspace.id : projectLabel;
  const host = ctx.byWorkspace && b.hosts.length > 1 ? b.hostName(workspace.hostId) : null;
  return (
    <View ref={drag.row}>
      {grouped && groupIndex > 0 && (
        <View
          style={{
            height: 1,
            backgroundColor: ui.sectionRule,
            marginHorizontal: 8,
            marginTop: ui.compact ? 8 : 10,
            marginBottom: ui.compact ? 6 : 7,
          }}
        />
      )}
      <View>
        <InsertionLine edge={drag.line} color={c.foreground} />
        {grouped && (
          <Pressable
            ref={drag.trigger}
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
              gap: 5,
              minHeight: ui.compact ? 44 : 25,
              marginTop: groupIndex === 0 ? 2 : 0,
              paddingLeft: 2,
              paddingRight: 9,
              borderRadius: 5,
              backgroundColor: pressed ? ui.rowPressed : hover ? ui.rowHover : "transparent",
            })}
          >
            <View style={{ opacity: hover ? 1 : 0.75 }}>
              <Icon
                name={open ? "ChevronDown" : "ChevronRight"}
                size={12}
                color={c.foregroundMuted}
              />
            </View>
            <View style={{ opacity: hover ? 1 : 0.82 }}>
              {project ? (
                <ProjectIcon project={project} size={13} displayName={projectLabel} />
              ) : (
                <Icon name="Folder" size={13} color={c.foregroundMuted} />
              )}
            </View>
            <Text
              numberOfLines={1}
              style={[
                ui.sectionLabel,
                { flexShrink: 1, minWidth: 0, color: hover ? c.foreground : c.foregroundMuted },
              ]}
            >
              {label}
            </Text>
            {host && (
              <Text
                numberOfLines={1}
                style={[ui.small, { maxWidth: "40%", opacity: ui.sectionDetailOpacity }]}
              >
                {host}
              </Text>
            )}
            <View style={{ flex: 1 }} />
            <Text
              style={[
                ui.small,
                { fontVariant: ["tabular-nums"], opacity: ui.sectionDetailOpacity },
              ]}
            >
              {rows.length}
            </Text>
          </Pressable>
        )}
        {(!grouped || open) &&
          rows.map((r, index) => <Chat key={r.key} {...{ ctx, rows, index, source }} />)}
      </View>
    </View>
  );
}

type ChatProps = Pick<GroupProps, "ctx" | "rows"> & {
  index: number;
  source: RefObject<DragSource>;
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
  const [picker, show] = useState<"time" | "sheet" | null>(null);
  const [hover, setHover] = useState(false),
    [focused, setFocused] = useState(false);
  const manual = ctx.manual && rows.length > 1;
  const order = (from: number, to: number) => void ctx.arrange(from, to, rows);
  const drag = useDrag(
    "chat",
    source,
    r.key,
    rows.length > 1 && ctx.draggable,
    (src, after) => {
      const from = rows.findIndex((x) => x.key === src);
      if (from >= 0) order(from, index + Number(after) - Number(from < index));
    },
    (delta) => order(index, index + delta),
  );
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
  const context = ctx.byWorkspace
    ? ""
    : [w?.title || w?.name, b.hosts.length > 1 ? b.hostName(r.hostId) : null]
        .filter(Boolean)
        .join(" · ");
  const model = a.model || a.provider;
  const stacked = ctx.narrow && !!context;
  return (
    <View>
      <View
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
      >
        <View
          ref={drag.row}
          style={{
            flexDirection: "row",
            alignItems: "center",
            minHeight: ui.compact ? 53 : ctx.grouped ? 41 : 43,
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
          <InsertionLine edge={drag.line} color={c.foreground} />
          <Pressable
            ref={drag.trigger}
            style={{
              flex: 1,
              minWidth: 0,
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              paddingVertical: ui.compact ? 7 : ctx.grouped ? 3 : 4,
              // Center the provider under the project icon. Flat lists keep the full width.
              paddingLeft: ctx.grouped ? 18 : 8,
              paddingRight: 4,
              minHeight: ui.compact ? 48 : ctx.grouped ? 41 : 42,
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
              {stacked && (
                <Text numberOfLines={1} style={ui.small}>
                  {context}
                </Text>
              )}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Text numberOfLines={1} style={[ui.small, { flex: 1, minWidth: 0 }]}>
                  {stacked ? model : [context, model].filter(Boolean).join(" · ")}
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
