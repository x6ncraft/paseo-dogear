import { useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import {
  useAgents,
  type PluginClientContext,
  type PluginSidebarItemProps,
  type PluginSidebarViewProps,
} from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { useBoard, visible } from "./client/data";
import { Queue } from "./client/queue";
import { ReviewPill } from "./client/pill";

export default function register(client: PluginClientContext) {
  const id = "queue";
  const zh = client.i18n.locale.toLowerCase().startsWith("zh");
  const controller = client.sidebarView;
  const toggle = () => controller.toggle(id);
  const subscribe = (fn: () => void) => controller.subscribe(fn);
  const isOpen = () => controller.isActive(id);
  function Launcher({ theme }: PluginSidebarItemProps) {
    const b = useBoard();
    const pending = useAgents({ where: (a) => visible(a) && b.lane(a) === "inbox" });
    const c = theme.colors;
    return (
      <SidebarRow
        icon="CircleDashed"
        label="Open Loop"
        onPress={() => void toggle()}
        trailing={
          <View
            style={{
              borderRadius: 6,
              paddingHorizontal: 7,
              paddingVertical: 2,
              backgroundColor: c.surface2,
            }}
          >
            <Text
              style={{ fontWeight: "600", color: c.foreground, fontSize: theme.fontSize?.sm ?? 12 }}
            >
              {b.unavailable ? "!" : b.loading ? "…" : pending.length}
            </Text>
          </View>
        }
      />
    );
  }
  function Entry(props: PluginSidebarItemProps) {
    const open = useSyncExternalStore(subscribe, isOpen);
    return open ? null : <Launcher {...props} />;
  }
  function Sidebar(props: PluginSidebarViewProps) {
    return <Queue {...props} exit={() => void controller.selectDefault()} />;
  }
  const remove = [
    client.addSidebarView({
      id,
      title: "Open Loop",
      description: zh
        ? "阅读保留待办，完成由你确认"
        : "Keep read chats pending until you finish them",
      Component: Sidebar,
    }),
    client.addSidebarHeaderItem({ id: "launch", title: "Open Loop", Component: Entry }),
    client.addCommandCenterItem({
      id: "toggle",
      context: "global",
      title: zh ? "切换 Open Loop 侧栏" : "Toggle Open Loop sidebar",
      keywords: ["inbox", "review", "待办"],
      icon: "PanelLeft",
      onSelect: toggle,
    }),
    client.addComposerPillItem({ id: "review", title: "Open Loop", Component: ReviewPill }),
  ];
  return () => {
    for (const dispose of remove.reverse()) dispose();
  };
}
