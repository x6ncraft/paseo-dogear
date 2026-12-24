import { useState } from "react";
import { Pressable, Text, View, type TextStyle } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginIcon } from "@getpaseo/plugin/client";
import { useActionHint, type Hint } from "./hints";
import { delays, due, type Lane } from "../shared/state";
import { when, type Words } from "./i18n";

export const glyphs: Record<Lane, string> = {
  inbox: "Inbox",
  running: "Activity",
  later: "Clock3",
  done: "CircleCheck",
};
export function palette(theme: PluginTheme, compact: boolean) {
  const c = theme.colors;
  const sm = theme.fontSize?.sm ?? 12;
  const base = theme.fontSize?.base ?? 14;
  const normal: TextStyle = {
    fontSize: Math.max(12, base - 1),
    color: c.foreground,
    lineHeight: base + 4,
  };
  const small: TextStyle = {
    fontSize: Math.max(10, sm - 1),
    color: c.foregroundMuted,
    lineHeight: sm + 4,
  };
  const tones: Record<Lane, string> = {
    inbox: c.accent,
    running: c.statusSuccess,
    later: c.statusWarning,
    done: c.foregroundMuted,
  };
  return { c, compact, normal, small, tones, hit: compact ? 36 : 27 };
}
export type UI = ReturnType<typeof palette>;

export function Action({
  ui,
  label,
  caption,
  hint,
  icon,
  onPress,
  color,
  selected,
  disabled = false,
  small = false,
}: {
  ui: UI;
  label: string;
  caption?: string;
  hint?: Hint;
  icon: PluginIcon;
  onPress: () => void;
  color?: string;
  selected?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const { c, hit } = ui;
  const tip = useActionHint(hint);
  const [hover, setHover] = useState(false);
  const size = small && !ui.compact ? 23 : hit;
  return (
    <Pressable
      accessibilityRole="button"
      ref={tip.ref}
      accessibilityLabel={label}
      accessibilityHint={hint?.detail}
      onFocus={tip.show}
      onBlur={tip.hide}
      disabled={disabled}
      onHoverIn={() => {
        setHover(true);
        tip.show();
      }}
      onHoverOut={() => {
        setHover(false);
        tip.hide();
      }}
      onPress={() => {
        tip.hide();
        onPress();
      }}
      style={({ pressed }) => ({
        width: caption ? undefined : size,
        flexDirection: "row",
        gap: 2,
        paddingHorizontal: caption ? 6 : 0,
        height: size,
        borderRadius: 7,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.5 : pressed ? 0.65 : 1,
        backgroundColor:
          pressed || hover || selected ? c.surface2 : caption ? c.surface1 : "transparent",
      })}
    >
      <View pointerEvents="none">
        <Icon
          icon={icon}
          color={hover || selected || caption ? c.foreground : (color ?? c.foregroundMuted)}
          size={ui.compact || typeof icon !== "string" ? 17 : 15}
        />
      </View>
      {caption ? (
        <Text numberOfLines={1} style={[ui.small, { color: c.foreground, fontWeight: "500" }]}>
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function Choice({
  ui,
  text,
  icon,
  detail,
  onPress,
  selected = false,
  muted = false,
}: {
  ui: UI;
  text: string;
  icon: string;
  detail?: string;
  onPress: () => void;
  selected?: boolean;
  muted?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const { c } = ui;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={({ pressed }) => ({
        minHeight: ui.compact ? 42 : 32,
        borderRadius: 7,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 8,
        backgroundColor: pressed || hover || selected ? c.surface2 : "transparent",
      })}
    >
      <Icon name={icon} size={14} color={selected ? c.accent : c.foregroundMuted} />
      <Text
        numberOfLines={1}
        style={[ui.normal, { flex: 1, color: muted ? c.foregroundMuted : c.foreground }]}
      >
        {text}
      </Text>
      {detail ? (
        <Text numberOfLines={1} style={ui.small}>
          {detail}
        </Text>
      ) : null}
      {selected ? <Icon name="Check" size={13} color={c.accent} /> : null}
    </Pressable>
  );
}

export function Snooze({
  ui,
  t,
  pick,
  cancel,
}: {
  ui: UI;
  t: Words;
  pick: (ms: number) => void;
  cancel: () => void;
}) {
  const now = Date.now();
  return (
    <View style={{ padding: 4 }}>
      <Text style={[ui.small, { paddingHorizontal: 8, paddingVertical: 5 }]}>{t("foldHint")}</Text>
      {delays.map((p) => {
        const time = due(now, p);
        return time > now ? (
          <Choice
            key={p}
            ui={ui}
            icon={
              p === "tomorrow"
                ? "Sunrise"
                : p === "monday"
                  ? "CalendarDays"
                  : p === "evening"
                    ? "Moon"
                    : "Clock3"
            }
            text={t(p)}
            detail={when(time, now, t).split(" ").pop()}
            onPress={() => pick(due(Date.now(), p))}
          />
        ) : null;
      })}
      <Choice ui={ui} muted text={t("cancel")} icon="X" onPress={cancel} />
    </View>
  );
}
