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
import { Action, Snooze, actionInset, type UI } from "./controls";
import { DecisionSheet } from "./menu";
import { foldedClock } from "./brand";
import { elapsed, when } from "./i18n";
import type { Agent, Board } from "./data";
import { shortPath } from "../shared/path";
import { useHint } from "./hints";
import { Activity } from "./activity";
import { useDrag, useFocusWithin, type DragSource } from "./web";

type Context = Pick<PluginSidebarViewProps, "active" | "navigation"> & {
  ui: UI;
  b: Board;
  lane: Lane;
  manual: boolean;
  grouped: boolean;
  byWorkspace: boolean;
  multiHost: boolean;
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
  open: boolean;
  toggle: () => void;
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

export function Section({ ctx, rows, workspace, groupIndex, open, toggle }: GroupProps) {
  const { ui, b, grouped } = ctx,
    { c } = ui;
  const w = useWorkspace(workspace);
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
  const host = b.hostName(workspace.hostId);
  const tip = useHint(
    !ui.compact && grouped
      ? {
          title: label,
          detail: ctx.byWorkspace
            ? [w?.projectDisplayName, host, w?.branch].filter(Boolean).join(" · ")
            : project
              ? host
              : undefined,
          directory: shortPath(ctx.byWorkspace ? w?.directory : w?.projectRootPath),
        }
      : undefined,
    drag.trigger,
    410,
  );
  return (
    <View
      ref={drag.row}
      style={{ marginBottom: grouped && groupIndex < ctx.keys.length - 1 ? (open ? 12 : 2) : 0 }}
    >
      <InsertionLine edge={drag.line} color={c.foreground} />
      {grouped && (
        <Pressable
          ref={drag.trigger}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={b.t(open ? "hide" : "show")}
          accessibilityState={{ expanded: open }}
          onHoverIn={() => {
            setHover(true);
            tip.show();
          }}
          onHoverOut={() => {
            setHover(false);
            tip.hide();
          }}
          onPressIn={tip.hide}
          onPress={() => {
            tip.hide();
            toggle();
          }}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            minHeight: ui.compact ? 44 : 25,
            paddingHorizontal: 8,
            borderRadius: 5,
            backgroundColor: pressed ? ui.rowPressed : hover ? ui.rowHover : "transparent",
          })}
        >
          <View
            style={[
              { width: 16, alignItems: "center", opacity: hover ? 1 : 0.75 },
              !ctx.byWorkspace && { position: "absolute", left: -5, width: 12 },
            ]}
          >
            <Icon
              name={open ? "ChevronDown" : "ChevronRight"}
              size={12}
              color={c.foregroundMuted}
            />
          </View>
          {!ctx.byWorkspace && (
            <View style={{ width: 16, alignItems: "center", opacity: hover ? 1 : 0.82 }}>
              {project ? (
                <ProjectIcon project={project} size={14} displayName={projectLabel} />
              ) : (
                <Icon name="Folder" size={14} color={c.foregroundMuted} />
              )}
            </View>
          )}
          <Text
            numberOfLines={1}
            style={[
              ui.sectionLabel,
              { flexShrink: 1, minWidth: 0, color: hover ? c.foreground : c.foregroundMuted },
            ]}
          >
            {label}
          </Text>
          {ctx.byWorkspace && ctx.multiHost && (
            <Text
              numberOfLines={1}
              style={[
                ui.small,
                { maxWidth: "45%", flexShrink: 2, minWidth: 0, opacity: ui.sectionDetailOpacity },
              ]}
            >
              {host}
            </Text>
          )}
          {!open && (
            <>
              <View style={{ flex: 1 }} />
              <Text
                style={[
                  ui.small,
                  { fontVariant: ["tabular-nums"], opacity: ui.sectionDetailOpacity },
                ]}
              >
                {rows.length}
              </Text>
            </>
          )}
        </Pressable>
      )}
      {(!grouped || open) &&
        rows.map((r, index) => <Chat key={r.key} {...{ ctx, rows, index, source }} />)}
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
  const [hover, setHover] = useState(false);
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
  const input = b.input(a);
  const error = !input && isError(a) && lane === "inbox";
  const title = a.title?.trim() || t("untitled");
  const tone = input ? c.statusWarning : error ? c.statusDanger : c.foregroundMuted;
  const hint = input
    ? t(input === "question" ? "needsInput" : "approve")
    : error
      ? t("failed")
      : lane === "later"
        ? when(b.deadline(r), b.now, t)
        : elapsed(a.lastActivityAt, b.now, t);
  const markable = !input && lane !== "running";
  const focused = useFocusWithin(drag.row);
  const reveal = !ui.compact && markable && (hover || focused || picker !== null);
  const [pressed, setPressed] = useState(false);
  const close = () => show(null);
  const host = b.hostName(r.hostId);
  const tip = useHint(
    !ui.compact && !picker
      ? {
          title,
          detail: [a.model || a.provider, host].filter(Boolean).join(" · "),
          directory: shortPath(a.cwd || w?.directory),
          request: input ? b.inputTitle(r) : undefined,
        }
      : undefined,
    drag.trigger,
    410,
  );
  const iconSize = ui.compact ? 16 : 14;
  const context = ctx.byWorkspace
    ? ""
    : [w?.title || w?.name || a.workspace.id, ctx.multiHost ? host : null]
        .filter(Boolean)
        .join(" · ");
  const minHeight = ui.compact ? 46 : ctx.byWorkspace ? 30 : 40;
  return (
    <View>
      <View onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
        <View
          ref={drag.row}
          style={{
            flexDirection: "row",
            alignItems: "center",
            minHeight,
            borderRadius: 6,
            paddingRight: reveal ? 8 - actionInset : ui.compact ? 0 : 8,
            backgroundColor: pressed
              ? ui.rowPressed
              : selected
                ? ui.rowSelected
                : hover || picker
                  ? ui.rowHover
                  : "transparent",
          }}
        >
          {input && (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
                borderRadius: 6,
                backgroundColor: ui.inputTint,
              }}
            >
              <View
                style={{
                  position: "absolute",
                  left: 1,
                  width: 2.5,
                  top: 5,
                  bottom: 5,
                  borderRadius: 2,
                  backgroundColor: c.statusWarning,
                }}
              />
            </View>
          )}
          <InsertionLine edge={drag.line} color={c.foreground} />
          <Pressable
            ref={drag.trigger}
            style={{
              flex: 1,
              minWidth: 0,
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              paddingLeft: 8,
              minHeight,
            }}
            onHoverIn={tip.show}
            onHoverOut={tip.hide}
            onPressIn={() => {
              tip.hide();
              setPressed(true);
            }}
            onPressOut={() => setPressed(false)}
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityHint={input || error ? hint : undefined}
            accessibilityState={{ selected }}
            onPress={() => {
              tip.hide();
              navigation.openAgent(r);
            }}
          >
            <View
              style={{
                width: 16,
                alignItems: "center",
                opacity: input || error || selected || hover || focused || ui.compact ? 1 : 0.72,
                marginBottom: context ? ui.small.lineHeight : 0,
              }}
            >
              {input || error ? (
                <Icon
                  name={
                    input === "question"
                      ? "MessageCircleQuestion"
                      : input
                        ? "ShieldAlert"
                        : "CircleAlert"
                  }
                  size={iconSize}
                  color={tone}
                />
              ) : (
                <ProviderIcon
                  provider={a.provider}
                  hostId={r.hostId}
                  size={iconSize}
                  color={selected ? c.foreground : c.foregroundMuted}
                />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: lane === "running" ? "center" : "baseline",
                  gap: 6,
                }}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    ui.normal,
                    {
                      flex: 1,
                      minWidth: 0,
                      fontWeight: selected || input || error ? "600" : "500",
                    },
                  ]}
                >
                  {title}
                </Text>
                {lane === "running" ? (
                  <Activity since={b.since(a)} ui={ui} t={t} />
                ) : (
                  !reveal && (
                    <Text
                      numberOfLines={1}
                      style={[
                        ui.small,
                        { color: tone, maxWidth: "49%", fontVariant: ["tabular-nums"] },
                        (input || error) && {
                          backgroundColor: input ? ui.inputBadge : ui.errorBadge,
                          borderRadius: 999,
                          overflow: "hidden",
                          fontWeight: "500",
                          fontSize: 11,
                          lineHeight: 17,
                          paddingHorizontal: 6,
                          maxWidth: "65%",
                        },
                      ]}
                    >
                      {hint}
                    </Text>
                  )
                )}
              </View>
              {!!context && (
                <Text numberOfLines={1} style={[ui.small, { opacity: ui.sectionDetailOpacity }]}>
                  {context}
                </Text>
              )}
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
            : reveal && (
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
