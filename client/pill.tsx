import { useState } from "react";
import { Text, View } from "react-native";
import {
  useAgent,
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import { palette, Choice, Snooze, glyphs } from "./controls";
import { useBoard, visible, type Move } from "./data";
import { when } from "./i18n";

export function ReviewPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const a = useAgent(agentId);
  const b = useBoard();
  if (!a || !visible(a) || b.unavailable) return null;
  const lane = b.lane(a);
  if (lane === "running" || a.attentionReason === "permission") return null;
  return (
    <ComposerPill
      icon={glyphs[lane]}
      label={lane === "later" ? when(b.deadline(a.ref), b.now, b.t) : b.t(lane)}
      title={"Open Loop · " + b.t(lane)}
      onPress={() => openPopover(ReviewMenu)}
    />
  );
}
function ReviewMenu({ agentId, layout, theme, close }: PluginComposerPillPopoverProps) {
  const a = useAgent(agentId);
  const ui = palette(theme, layout.compact);
  const b = useBoard(),
    { t } = b;
  const [snoozing, pick] = useState(false);
  if (!a) return null;
  const lane = b.lane(a);
  async function move(target: Move) {
    if (a && (await b.move([a.ref], target))) close();
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 9 }}>
      <View style={{ minWidth: layout.compact ? 0 : 212 }}>
        <Text numberOfLines={1} style={[ui.small, { margin: 7 }]}>
          {a.title || t("untitled")}
        </Text>
        {lane === "running" || a.attentionReason === "permission" ? (
          <Text style={ui.normal}>{t(lane)}</Text>
        ) : snoozing ? (
          <Snooze ui={ui} t={t} pick={(x) => void move(x)} cancel={() => pick(false)} />
        ) : (
          <>
            {lane !== "done" ? (
              <Choice
                ui={ui}
                text={t("doneAction")}
                icon="Check"
                onPress={() => void move("done")}
              />
            ) : null}
            <Choice ui={ui} text={t("snooze")} icon="Clock3" onPress={() => pick(true)} />
            {lane !== "inbox" ? (
              <Choice ui={ui} text={t("reopen")} icon="Undo2" onPress={() => void move("inbox")} />
            ) : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}
