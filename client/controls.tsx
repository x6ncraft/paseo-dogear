import { useState } from "react";
import { Pressable, Text, View, type TextStyle } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginIcon } from "@getpaseo/plugin/client";
import { useHint, type Hint } from "./hints";
import { delays, due, type Lane } from "../shared/state";
import { when, type Words } from "./i18n";

const desktopHit = 27,
  desktopIcon = 16;
// Align the visible glyph with the text edge while preserving the larger click target.
export const actionInset = (desktopHit - desktopIcon) / 2;

export const glyphs: Record<Lane, string> = {
  inbox: "Inbox",
  running: "Activity",
  later: "Clock3",
  done: "CircleCheck",
};
export function palette(theme: PluginTheme, compact: boolean) {
  const c = theme.colors;
  const sm = Math.max(compact ? 13 : 10, theme.fontSize?.sm ?? 12);
  const base = Math.max(compact ? 16 : 12, theme.fontSize?.base ?? 14);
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
  const hex = c.surface0.replace("#", "");
  const rgb =
    hex.length === 3
      ? hex
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : hex;
  const light =
    [0.299, 0.587, 0.114].reduce(
      (sum, w, i) => sum + w * parseInt(rgb.slice(i * 2, i * 2 + 2), 16),
      0,
    ) > 128;
  return {
    c,
    compact,
    normal,
    small,
    sectionLabel: { ...small, fontSize: sm, fontWeight: "500" } as const,
    inputTint: light ? "rgba(123,93,57,0.06)" : "rgba(192,150,100,0.09)",
    inputBadge: light ? "rgba(123,93,57,0.105)" : "rgba(192,150,100,0.14)",
    errorBadge: light ? "rgba(157,67,59,0.09)" : "rgba(216,132,123,0.13)",
    sectionDetailOpacity: light ? 0.85 : 0.76,
    statusTint: light ? "rgba(0,0,0,0.032)" : "rgba(255,255,255,0.045)",
    statusHeight: compact ? 44 : 28,
    hit: compact ? 44 : desktopHit,
    rowHover: light ? "rgba(0,0,0,0.045)" : "rgba(255,255,255,0.06)",
    rowSelected: light ? "rgba(0,0,0,0.085)" : "rgba(255,255,255,0.11)",
    rowPressed: light ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.09)",
  };
}
export type UI = ReturnType<typeof palette>;

export function Action({
  ui,
  label,
  hint,
  icon,
  onPress,
  selected,
  disabled = false,
}: {
  ui: UI;
  label: string;
  hint?: Hint;
  icon: PluginIcon;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
}) {
  const { c, hit } = ui;
  const tip = useHint(ui.compact ? undefined : hint);
  const [hover, setHover] = useState(false);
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
        width: hit,
        height: hit,
        borderRadius: 7,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.5 : pressed ? 0.65 : 1,
        backgroundColor: pressed
          ? ui.rowPressed
          : selected
            ? ui.rowSelected
            : hover
              ? ui.rowHover
              : "transparent",
      })}
    >
      <View pointerEvents="none">
        <Icon
          icon={icon}
          color={hover || selected ? c.foreground : c.foregroundMuted}
          size={ui.compact ? 19 : desktopIcon}
        />
      </View>
    </Pressable>
  );
}

export function Choice({
  ui,
  text,
  icon,
  detail,
  description,
  toggle = false,
  disabled = false,
  onPress,
  selected = false,
  muted = false,
}: {
  ui: UI;
  text: string;
  icon?: PluginIcon;
  detail?: string;
  description?: string;
  toggle?: boolean;
  disabled?: boolean;
  onPress: () => void;
  selected?: boolean;
  muted?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const { c } = ui;
  return (
    <Pressable
      accessibilityRole={toggle ? "checkbox" : "button"}
      accessibilityState={toggle ? { checked: selected, disabled } : { disabled, selected }}
      disabled={disabled}
      accessibilityLabel={text}
      accessibilityHint={description ?? detail}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={({ pressed }) => ({
        minHeight: ui.compact ? 46 : icon ? 29 : 26,
        paddingVertical: description ? 10 : icon ? 4 : 2,
        borderRadius: 7,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 8,
        backgroundColor: pressed ? ui.rowPressed : hover ? ui.rowHover : "transparent",
      })}
    >
      {icon && (
        <Icon
          icon={icon}
          size={ui.compact ? 19 : 16}
          color={selected || description ? c.foreground : c.foregroundMuted}
        />
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text
          numberOfLines={ui.compact ? undefined : 1}
          style={[
            ui.normal,
            {
              fontWeight: description ? "600" : "400",
              color: muted ? c.foregroundMuted : c.foreground,
            },
          ]}
        >
          {text}
        </Text>
        {description ? <Text style={ui.small}>{description}</Text> : null}
      </View>
      {detail ? (
        <Text numberOfLines={1} style={ui.small}>
          {detail}
        </Text>
      ) : null}
      {selected ? <Icon name="Check" size={13} color={c.foreground} /> : null}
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
