import { Text, View } from "react-native";
import {
  useAgent,
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import { Decisions } from "./menu";
import { palette, glyphs } from "./controls";
import { useBoard } from "./data";
import { when } from "./i18n";

export function ReviewPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const a = useAgent(agentId);
  const b = useBoard();
  if (!a || !b.includes(a, true) || b.missing || b.loading) return null;
  const lane = b.lane(a);
  if (lane === "running" || b.input(a)) return null;
  return (
    <ComposerPill
      icon={glyphs[lane]}
      label={lane === "later" ? when(b.deadline(a.ref), b.now, b.t) : b.t(lane)}
      title={"Dogear · " + b.t(lane)}
      onPress={() => openPopover(ReviewMenu)}
    />
  );
}
function ReviewMenu({ agentId, layout, theme, close }: PluginComposerPillPopoverProps) {
  const a = useAgent(agentId);
  const ui = palette(theme, layout.compact || layout.platform !== "web");
  const b = useBoard(),
    { t } = b;
  if (!a || !b.includes(a, true) || b.missing || b.loading) return null;
  const lane = b.lane(a);
  const input = b.input(a);
  return (
    <ScrollView contentContainerStyle={{ padding: 9 }}>
      <View style={{ minWidth: layout.compact ? 0 : 212 }}>
        <Text numberOfLines={1} style={[ui.small, { margin: 7 }]}>
          {a.title || t("untitled")}
        </Text>
        {lane === "running" || input ? (
          <Text style={ui.normal}>
            {input ? t(input === "question" ? "needsInput" : "approve") : t(lane)}
          </Text>
        ) : (
          <Decisions
            ui={ui}
            b={b}
            lane={lane}
            canPin={b.canPin(a.ref)}
            close={close}
            move={(target) => b.move([a.ref], target)}
          />
        )}
      </View>
    </ScrollView>
  );
}
