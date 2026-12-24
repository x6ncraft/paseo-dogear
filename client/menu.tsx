import { useState, type RefObject } from "react";
import { Pressable, Text, View } from "react-native";
import { Modal, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { foldedClock, foldedClockTouch, mark } from "./brand";
import { Choice, Snooze, type UI } from "./controls";
import type { Board, Move, useListing } from "./data";
import type { Lane } from "../shared/state";
import { useDismiss } from "./web";

interface ActionsProps {
  ui: UI;
  b: Board;
  lane: Lane;
  move: (target: Move) => Promise<boolean>;
  close: () => void;
  sortable?: { index: number; count: number; move: (to: number) => void };
  markable?: boolean;
}

export function Decisions({ ui, b, lane, move, close, sortable, markable = true }: ActionsProps) {
  const { t } = b;
  const [picking, pick] = useState(false);
  async function apply(target: Move) {
    if (!b.saving && (await move(target))) close();
  }
  if (picking && markable)
    return <Snooze ui={ui} t={t} pick={(ms) => void apply(ms)} cancel={() => pick(false)} />;
  return (
    <View style={{ gap: 2 }}>
      {markable && (
        <>
          <Choice
            ui={ui}
            text={t("snooze")}
            icon={ui.compact ? foldedClockTouch : foldedClock}
            description={ui.compact ? t("foldHint") : undefined}
            onPress={() => pick(true)}
          />
          {lane !== "done" && (
            <Choice
              ui={ui}
              text={t("doneAction")}
              icon="CircleCheck"
              description={ui.compact ? t("finishHint") : undefined}
              disabled={b.saving}
              onPress={() => void apply("done")}
            />
          )}
          {lane !== "inbox" && (
            <Choice
              ui={ui}
              text={t("reopen")}
              icon="Undo2"
              description={ui.compact ? t("reopenHint") : undefined}
              disabled={b.saving}
              onPress={() => void apply("inbox")}
            />
          )}
        </>
      )}
      {sortable && (
        <>
          {markable && <Rule ui={ui} />}
          {(
            [
              ["moveTop", "ArrowUpToLine", 0],
              ["moveUp", "ArrowUp", sortable.index - 1],
              ["moveDown", "ArrowDown", sortable.index + 1],
            ] as const
          ).map(([key, icon, to]) => (
            <Choice
              key={key}
              ui={ui}
              text={t(key)}
              icon={icon}
              disabled={b.saving || to < 0 || to >= sortable.count || to === sortable.index}
              onPress={() => {
                close();
                sortable.move(to);
              }}
            />
          ))}
          {!ui.compact && <Choice ui={ui} muted text={t("cancel")} icon="X" onPress={close} />}
        </>
      )}
    </View>
  );
}

function Rule({ ui }: { ui: UI }) {
  return (
    <View
      style={{ height: 1, backgroundColor: ui.c.border, marginHorizontal: 7, marginVertical: 4 }}
    />
  );
}
export function DecisionSheet({ title, ...props }: ActionsProps & { title: string }) {
  return (
    <Modal
      open
      title={props.b.t("brand")}
      icon={<Icon icon={mark} size={20} color={props.ui.c.foreground} />}
      onOpenChange={(open) => {
        if (!open) props.close();
      }}
    >
      <Modal.Content contentContainerStyle={{ padding: 12, gap: 5 }}>
        <Text
          numberOfLines={3}
          style={[props.ui.normal, { fontWeight: "600", paddingHorizontal: 8 }]}
        >
          {title}
        </Text>
        <Rule ui={props.ui} />
        <Decisions {...props} />
      </Modal.Content>
    </Modal>
  );
}

export function DisplayMenu({
  controls,
  inHeader,
  ui,
  b,
  view,
  close,
}: {
  ui: UI;
  b: Board;
  view: ReturnType<typeof useListing>;
  controls: RefObject<View | null>;
  inHeader: boolean;
  close: () => void;
}) {
  const { options: o, change, ready } = view;
  const { t } = b;
  const ref = useDismiss(close, ui.compact, controls);
  const section = (text: string) => (
    <Text style={[ui.small, { fontWeight: "600", paddingHorizontal: 8, paddingVertical: 4 }]}>
      {text}
    </Text>
  );
  const choose = (patch: Parameters<typeof change>[0]) => {
    void change(patch);
    if (!ui.compact) close();
  };
  const contents = (
    <View>
      {section(t("groupBy"))}
      {(["byWorkspace", "byProject", "noGrouping"] as const).map((grouping) => (
        <Choice
          ui={ui}
          key={grouping}
          text={t(grouping)}
          icon={
            grouping === "byWorkspace"
              ? "PanelsTopLeft"
              : grouping === "byProject"
                ? "Folders"
                : "List"
          }
          disabled={!ready}
          selected={o.grouping === grouping}
          onPress={() => choose({ grouping })}
        />
      ))}
      <Rule ui={ui} />
      {section(t("sortBy"))}
      {(
        [
          ["queued", "sortQueued", "ListOrdered"],
          ["recent", "sortRecent", "History"],
          ["manual", "sortManual", "GripVertical"],
        ] as const
      ).map(([sort, key, icon]) => (
        <Choice
          ui={ui}
          key={sort}
          icon={icon}
          text={t(key)}
          disabled={!ready}
          selected={o.sort === sort}
          onPress={() => choose({ sort })}
        />
      ))}
      <Rule ui={ui} />
      {section(t("filterBy"))}
      {(b.hosts.length > 1 || o.host !== "") && (
        <>
          <Choice
            ui={ui}
            text={t("allHosts")}
            icon="Layers"
            disabled={!ready}
            selected={!o.host}
            onPress={() => choose({ host: "" })}
          />
          {b.hosts.map((h) => (
            <Choice
              ui={ui}
              key={h.serverId}
              text={h.label}
              icon="Monitor"
              detail={h.status !== "online" ? t("offline") : undefined}
              selected={o.host === h.serverId}
              disabled={!ready}
              onPress={() => choose({ host: h.serverId })}
            />
          ))}
        </>
      )}
      <Choice
        ui={ui}
        toggle
        text={t("helpers")}
        icon="GitFork"
        selected={o.helpers}
        disabled={!ready}
        onPress={() => choose({ helpers: !o.helpers })}
      />
    </View>
  );
  if (ui.compact)
    return (
      <Modal
        open
        title={t("display")}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <Modal.Content contentContainerStyle={{ padding: 10 }}>{contents}</Modal.Content>
      </Modal>
    );
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 10 }}>
      <Pressable
        accessible={false}
        onPress={close}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <View
        ref={ref}
        style={{
          marginTop: inHeader ? 2 : 32,
          marginRight: 8,
          marginBottom: 8,
          width: 232,
          maxWidth: "94%",
          alignSelf: "flex-end",
          flexShrink: 1,
          backgroundColor: ui.c.surface0,
          borderRadius: 10,
          borderColor: ui.c.border,
          borderWidth: 1,
          shadowColor: "#000",
          shadowOpacity: 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
        }}
      >
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 5 }}>
          {contents}
        </ScrollView>
      </View>
    </View>
  );
}
