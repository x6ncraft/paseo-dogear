import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, Platform, Text, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { duration } from "../shared/activity";
import type { UI } from "./controls";
import type { Words } from "./i18n";

export function Activity({ since, ui, t }: { since: number; ui: UI; t: Words }) {
  const [turn] = useState(() => new Animated.Value(0));
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const spin = Animated.loop(
      Animated.timing(turn, {
        toValue: 1,
        duration: 1050,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== "web",
        isInteraction: false,
      }),
    );
    spin.start();
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      spin.stop();
    };
  }, [turn]);
  const rotate = useMemo(
    () => turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }),
    [turn],
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Animated.View style={{ width: 12, height: 12, transform: [{ rotate }] }}>
        <Icon name="LoaderCircle" size={12} color={ui.c.foregroundMuted} />
      </Animated.View>
      <Text numberOfLines={1} style={[ui.small, { fontVariant: ["tabular-nums"] }]}>
        {duration(now - since, {
          seconds: t("seconds"),
          minutes: t("minutes"),
          hours: t("hours"),
          remainder: t("remainder"),
        })}
      </Text>
    </View>
  );
}
