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
import { mark } from "./client/brand";
import { Queue } from "./client/queue";
import { ReviewPill } from "./client/pill";

export default function register(client: PluginClientContext) {
  const id = "queue";
  const zh = client.i18n.locale.toLowerCase().startsWith("zh");
  const title = zh ? "Dogear · 折角" : "Dogear";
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
        icon={mark}
        label={title}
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
      title,
      description: zh
        ? "在一个侧栏里查看多台主机的会话。点开回复，待办还在。"
        : "A multi-host inbox for agent chats. Reading keeps your place.",
      Component: Sidebar,
    }),
    client.addSidebarHeaderItem({ id: "launch", title, Component: Entry }),
    client.addCommandCenterItem({
      id: "toggle",
      context: "global",
      title: zh ? "切换 Dogear · 折角侧栏" : "Toggle Dogear sidebar",
      keywords: [
        "dogear",
        "agent inbox",
        "sidebar",
        "session",
        "chat",
        "workspace",
        "multi-host",
        "follow up",
        "review",
        "unread",
        "snooze",
        "todo",
        "折角",
        "侧栏",
        "会话",
        "工作区",
        "多主机",
        "收件箱",
        "未读",
        "已读",
        "待办",
        "跟进",
        "稍后",
      ],
      icon: mark,
      onSelect: toggle,
    }),
    client.addComposerPillItem({ id: "review", title, Component: ReviewPill }),
  ];
  return () => {
    for (const dispose of remove.reverse()) dispose();
  };
}
