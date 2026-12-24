import { useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Text, View } from "react-native";
import {
  type PluginClientContext,
  type PluginSidebarItemProps,
  type PluginSidebarViewProps,
} from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { useBoard, useLanes } from "./client/data";
import { actionInset } from "./client/controls";
import { mark } from "./client/brand";
import { createHeaderSlot } from "./client/header";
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
  const header = createHeaderSlot();
  function Badge({ theme }: PluginSidebarItemProps) {
    const b = useBoard();
    const { pending } = useLanes(b);
    const c = theme.colors;
    return (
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
          {b.unavailable ? "!" : b.loading ? "…" : pending}
        </Text>
      </View>
    );
  }
  function Entry(props: PluginSidebarItemProps) {
    const open = useSyncExternalStore(subscribe, isOpen);
    const [buttons, setButtons] = useState<ReactNode>(null);
    useLayoutEffect(() => header.mount(setButtons), []);
    const compact = props.layout.compact || props.layout.platform !== "web";
    return (
      <View>
        <SidebarRow
          icon={mark}
          label={title}
          onPress={() => void toggle()}
          trailing={open ? <View style={{ width: compact ? 90 : 56 }} /> : <Badge {...props} />}
        />
        {/* Keep the independent actions out of SidebarRow's pressable trailing area. */}
        {open && (
          <View
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              right: compact ? (props.layout.compact ? 8 : 16) : 16 - actionInset,
              justifyContent: "center",
            }}
          >
            {buttons}
          </View>
        )}
      </View>
    );
  }
  function Sidebar(props: PluginSidebarViewProps) {
    return <Queue {...props} header={header} exit={() => void controller.selectDefault()} />;
  }
  const remove = [
    client.addSidebarView({
      id,
      title,
      description: zh
        ? "汇总多台主机的会话。点开回复仍留在待处理，可稍后处理或标为完成。"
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
        "project",
        "multi-host",
        "follow up",
        "review",
        "unread",
        "snooze",
        "todo",
        "pending",
        "later",
        "bookmark",
        "sort",
        "zhejiao",
        "折角",
        "侧栏",
        "会话",
        "对话",
        "回复",
        "工作区",
        "项目",
        "多主机",
        "跨主机",
        "收件箱",
        "队列",
        "待处理",
        "待办",
        "跟进",
        "未读",
        "已读",
        "稍后",
        "稍后处理",
        "延后",
        "搁置",
        "提醒",
        "书签",
        "已完成",
        "排序",
        "置顶",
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
