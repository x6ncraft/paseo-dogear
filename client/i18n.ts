import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
const messages = defineTranslations({
  resources: {
    en: {
      brand: "Dogear",
      inbox: "Inbox",
      running: "Active",
      later: "Later",
      done: "Done",
      display: "Display",
      displayHint: "Grouping, sorting and filters",
      groupBy: "Group by",
      byProject: "By project",
      noGrouping: "No grouping",
      noProject: "No project",
      sortBy: "Sort by",
      sortRecent: "Recent activity",
      sortQueued: "Queue order",
      sortManual: "Manual order",
      moveTop: "Move to top",
      moveUp: "Move up",
      moveDown: "Move down",
      reorder: "Drag to reorder",
      filterBy: "Filter",
      allHosts: "All hosts",
      helpers: "Show same-workspace subagents",
      empty: "No pending chats",
      caughtUp: "All caught up.",
      start: "Your agent replies will appear here.",
      idle: "No chats running",
      none: "No chats folded for later",
      first: "Chats you mark done will appear here.",
      back: "Back",
      aside: "Back to the Paseo sidebar",
      viewError: "Couldn’t save display settings. Try again.",
      foldHint: "Returns to Inbox at the time you choose.",
      finishHint:
        "This turn only. Read status stays the same. Your next question brings the chat back.",
      reopenHint: "Pick up where you left off.",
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
      readError: "Couldn’t load saved state",
      writeError: "Couldn’t save. Check the host and try again.",
      stale: "Another device made a change. Review and retry.",
      wait: "Waiting for host…",
      show: "Expand group",
      hide: "Collapse group",
    },
    "zh-CN": {
      brand: "Dogear · 折角",
      inbox: "待处理",
      running: "进行中",
      later: "稍后",
      done: "已完成",
      display: "显示",
      displayHint: "分组、排序与筛选",
      groupBy: "分组",
      byProject: "按项目",
      noGrouping: "不分组",
      noProject: "无项目",
      sortBy: "排序",
      sortRecent: "按最近活跃",
      sortQueued: "按入队顺序",
      sortManual: "手动排序",
      moveTop: "置顶",
      moveUp: "上移",
      moveDown: "下移",
      reorder: "拖动排序",
      filterBy: "筛选",
      allHosts: "全部主机",
      helpers: "显示同工作区子会话",
      empty: "暂无待处理的会话",
      caughtUp: "全都处理完了",
      start: "Agent 回复后会出现在这里",
      idle: "暂无进行中的会话",
      none: "暂无稍后处理的会话",
      first: "标为完成的会话会列在这里",
      back: "返回",
      aside: "返回 Paseo 默认侧栏",
      viewError: "显示设置保存失败，请重试。",
      foldHint: "到点自动放回待处理。",
      finishHint: "仅完成这一轮，不改已读状态。继续追问后，新回复会回到待处理。",
      reopenHint: "现在继续跟进这条会话。",
      approve: "待授权",
      failed: "出错",
      doneAction: "标为完成",
      actions: "会话操作",
      snooze: "稍后处理",
      reopen: "放回待处理",
      undo: "撤销",
      cancel: "取消",
      updated: "已放回待处理",
      hour: "1 小时后",
      three: "3 小时后",
      evening: "今晚",
      tomorrow: "明天",
      monday: "下周一",
      saved: "已标为完成",
      paused: "已设为稍后处理",
      today: "今天",
      now: "刚刚",
      min: " 分钟前",
      hr: " 小时前",
      day: " 天前",
      untitled: "未命名会话",
      retry: "重试",
      offline: "离线",
      check: "无法确认会话最新状态",
      loading: "正在加载会话…",
      readError: "无法读取处理记录",
      writeError: "保存失败，请检查主机连接后重试。",
      stale: "其他设备刚更新过状态，请确认后重试。",
      wait: "正在同步会话状态…",
      show: "展开分组",
      hide: "收起分组",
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
