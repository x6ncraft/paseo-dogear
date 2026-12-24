import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
const messages = defineTranslations({
  resources: {
    en: {
      brand: "Dogear",
      inbox: "Inbox",
      running: "Active",
      later: "Later",
      done: "Done",
      filters: "Filters",
      allHosts: "All hosts",
      helpers: "Show subagents",
      empty: "No pending chats",
      caughtUp: "All caught up.",
      start: "Your agent replies will appear here.",
      idle: "No chats running",
      none: "No pages folded for later",
      first: "Chats you mark done will appear here.",
      back: "Back",
      aside: "Back to the Paseo sidebar",
      filterHint: "Workspace visibility and filters",
      hideEmpty: "Hide empty workspaces",
      viewError: "Couldn’t save this view. Try again.",
      foldHint: "Returns to Inbox at the time you choose.",
      finishHint:
        "This turn only. Read status stays the same. Your next question brings the chat back.",
      reopenHint: "Pick up where you left off.",
      workspaceActions: "Workspace actions",
      openWorkspace: "Open workspace",
      approve: "Approval",
      failed: "Error",
      doneAction: "Mark done",
      actions: "Chat actions",
      snooze: "Fold for later",
      reopen: "Move to Inbox",
      undo: "Undo",
      cancel: "Cancel",
      updated: "Moved to Inbox",
      hour: "In 1 hour",
      three: "In 3 hours",
      evening: "This evening",
      tomorrow: "Tomorrow",
      monday: "Next Monday",
      saved: "Marked done",
      paused: "Folded for later",
      today: "Today",
      now: "Now",
      min: "m",
      hr: "h",
      day: "d",
      untitled: "Untitled chat",
      retry: "Retry",
      offline: "Offline",
      check: "Could not verify new turns",
      loading: "Loading chats…",
      readError: "Cannot load decisions",
      writeError: "Couldn’t save. Check the host and try again.",
      stale: "Another device made a change. Review and retry.",
      wait: "Waiting for host…",
      show: "Show chats",
      hide: "Hide chats",
    },
    "zh-CN": {
      brand: "Dogear · 折角",
      inbox: "待处理",
      running: "进行中",
      later: "稍后",
      done: "已完成",
      filters: "筛选",
      allHosts: "全部主机",
      helpers: "显示子会话",
      empty: "暂时没有待处理的会话",
      caughtUp: "都处理完了",
      start: "新的回复会出现在这里",
      idle: "暂无进行中的会话",
      none: "还没有折过角的会话",
      first: "这里会列出你标为完成的会话",
      back: "收起",
      aside: "收起折角，回到 Paseo 侧栏",
      filterHint: "筛选会话和工作区",
      hideEmpty: "隐藏空工作区",
      viewError: "没能保存显示设置，请重试。",
      foldHint: "到点自动回到「待处理」。",
      finishHint: "只标记这次提问，已读状态不变。再追问时，新回复会回到「待处理」。",
      reopenHint: "立即放回列表，继续跟进。",
      workspaceActions: "工作区操作",
      openWorkspace: "打开工作区",
      approve: "待授权",
      failed: "出错",
      doneAction: "标为完成",
      actions: "会话操作",
      snooze: "移到「稍后」",
      reopen: "移回「待处理」",
      undo: "撤销",
      cancel: "取消",
      updated: "已移回「待处理」",
      hour: "1 小时后",
      three: "3 小时后",
      evening: "今晚",
      tomorrow: "明天",
      monday: "下周一",
      saved: "已标为完成",
      paused: "已移到「稍后」",
      today: "今天",
      now: "刚刚",
      min: " 分钟前",
      hr: " 小时前",
      day: " 天前",
      untitled: "未命名会话",
      retry: "重试",
      offline: "离线",
      check: "暂时无法确认会话是否有更新",
      loading: "正在载入会话…",
      readError: "无法读取会话状态",
      writeError: "保存失败，请检查主机连接后重试。",
      stale: "另一台设备刚更新了这条会话，请查看后重试。",
      wait: "正在获取会话状态…",
      show: "展开工作区",
      hide: "收起工作区",
    },
  },
});
export function useWords() {
  return useTranslation(messages).t;
}
export type Words = ReturnType<typeof useWords>;
export function when(ms: number, now: number, t: Words) {
  const d = new Date(ms);
  const pad = (s: number) => String(s).padStart(2, "0");
  const day = (x: number) => new Date(x).toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const label =
    day(ms) === day(now)
      ? t("today")
      : day(ms) === tomorrow.toDateString()
        ? t("tomorrow")
        : d.getMonth() + 1 + "/" + d.getDate();
  return label + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
export function elapsed(iso: string, now: number, t: Words) {
  const mins = Math.floor((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(mins) || mins < 1) return t("now");
  return mins < 60
    ? mins + t("min")
    : mins < 1440
      ? Math.floor(mins / 60) + t("hr")
      : Math.floor(mins / 1440) + t("day");
}
