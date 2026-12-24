import { useState } from "react";
import { Text, View } from "react-native";
import { Modal, Icon } from "@getpaseo/plugin/client/ui";
import { foldedClock, mark } from "./brand";
import { Choice, Snooze, type UI } from "./controls";
import type { Board, Move } from "./data";
import type { Lane } from "../shared/state";

interface ActionsProps {
  ui: UI;
  b: Board;
  lane: Lane;
  count?: number;
  openWorkspace?: () => void;
  move: (target: Move) => Promise<boolean>;
  close: () => void;
}

// The sidebar and the chat composer share the same decisions and explanation.
export function Decisions({ ui, b, lane, count, move, close, openWorkspace }: ActionsProps) {
  const { t } = b;
  const [picking, pick] = useState(false);
  const suffix = count === undefined ? "" : " (" + count + ")";
  async function apply(target: Move) {
    if (!b.saving && (await move(target))) close();
  }
  if (picking && count !== 0)
    return <Snooze ui={ui} t={t} pick={(ms) => void apply(ms)} cancel={() => pick(false)} />;
  return (
    <View style={{ gap: 2 }}>
      {openWorkspace ? (
        <Choice
          ui={ui}
          text={t("openWorkspace")}
          icon="FolderOpen"
          onPress={() => {
            close();
            openWorkspace();
          }}
        />
      ) : null}
      {count !== 0 ? (
        <Choice
          ui={ui}
          text={t("snooze") + suffix}
          icon={foldedClock}
          description={ui.compact ? t("foldHint") : undefined}
          onPress={() => pick(true)}
        />
      ) : null}
      {count !== 0 && lane !== "done" ? (
        <Choice
          ui={ui}
          text={t("doneAction") + suffix}
          icon="CircleCheck"
          disabled={b.saving}
          description={ui.compact ? t("finishHint") : undefined}
          onPress={() => void apply("done")}
        />
      ) : null}
      {lane !== "inbox" ? (
        <Choice
          ui={ui}
          text={t("reopen")}
          icon="Undo2"
          disabled={b.saving}
          description={ui.compact ? t("reopenHint") : undefined}
          onPress={() => void apply("inbox")}
        />
      ) : null}
      {count !== undefined && !ui.compact ? (
        <Choice ui={ui} muted text={t("cancel")} icon="X" onPress={close} />
      ) : null}
    </View>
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
      <Modal.Content contentContainerStyle={{ padding: 12, gap: 6 }}>
        <Text
          numberOfLines={3}
          style={[props.ui.normal, { fontWeight: "600", paddingHorizontal: 8 }]}
        >
          {title}
        </Text>
        <View style={{ height: 1, backgroundColor: props.ui.c.border, marginHorizontal: 8 }} />
        <Decisions {...props} />
      </Modal.Content>
    </Modal>
  );
}
