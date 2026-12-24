import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
const messages = defineTranslations({
  resources: {
    en: {
      brand: "Dogear",
      inbox: "Inbox",
      running: "Active",
      later: "Later",
      done: "Done",
      chats: "Chats",
      spaces: "Workspaces",
      search: "Find a chat or workspace",
      clear: "Clear search",
      filters: "Filters",
      allHosts: "All hosts",
      helpers: "Show subagents",
      empty: "No pending chats",
      caughtUp: "All caught up",
      start: "Your agent replies will appear here.",
      welcome: "We’ll keep your place.",
      idle: "No chats running",
      none: "No snoozed chats",
      first: "No completed chats yet",
      noHits: "No matches",
      noSpaces: "No workspaces",
      aside: "Switch to Paseo sidebar",
      enter: "Open Dogear",
      review: "Needs review",
      approve: "Approval",
      failed: "Error",
      working: "Running",
      doneAction: "Mark done",
      snooze: "Snooze",
      reopen: "Move to inbox",
      undo: "Undo",
      cancel: "Cancel",
      updated: "Moved to inbox",
      hour: "In 1 hour",
      three: "In 3 hours",
      evening: "This evening",
      tomorrow: "Tomorrow",
      monday: "Next Monday",
      saved: "Marked done",
      paused: "Snoozed until",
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
      finishSet: "Finish pending chats",
      snoozeSet: "Snooze pending chats",
      confirm: "Confirm",
      returnSet: "Reopen chats",
      missing: "No pending chats",
      queue: "Review queue",
      attention: "Needs input",
      other: "Other",
      all: "All",
    },
    "zh-CN": {
      brand: "Dogear · 折角",
      inbox: "待处理",
      running: "进行中",
      later: "稍后",
      done: "已完成",
      chats: "会话",
      spaces: "工作区",
      search: "搜索会话或工作区",
      clear: "清除搜索",
      filters: "筛选",
      allHosts: "全部主机",
      helpers: "显示子会话",
      empty: "暂无待处理会话",
      caughtUp: "这一页，翻过去了。",
      start: "有了新的回复，就会出现在这里。",
      welcome: "先去忙，这页给你留着。",
      idle: "没有进行中的会话",
      none: "没有延后的会话",
      first: "标为完成的会话会留在这里",
      noHits: "没有匹配项",
      noSpaces: "暂无工作区",
      aside: "切回原生侧栏",
      enter: "打开折角侧栏",
      review: "待处理",
      approve: "待授权",
      failed: "出错",
      working: "进行中",
      doneAction: "标为完成",
      snooze: "稍后处理",
      reopen: "移回待处理",
      undo: "撤销",
      cancel: "取消",
      updated: "已移回待处理",
      hour: "1 小时后",
      three: "3 小时后",
      evening: "今晚",
      tomorrow: "明天",
      monday: "下周一",
      saved: "已完成",
      paused: "已延后至",
      today: "今天",
      now: "刚刚",
      min: " 分钟",
      hr: " 小时",
      day: " 天",
      untitled: "未命名会话",
      retry: "重试",
      offline: "离线",
      check: "暂时无法核对新提问",
      loading: "正在载入会话…",
      readError: "无法读取处理记录",
      writeError: "保存失败，请检查主机连接后重试。",
      stale: "其他设备刚刚有改动，请核对后重试。",
      wait: "等待主机响应…",
      show: "展开会话",
      hide: "收起会话",
      finishSet: "完成待处理会话",
      snoozeSet: "延后待处理会话",
      confirm: "确认",
      returnSet: "重新打开会话",
      missing: "没有待处理的会话",
      queue: "待办",
      attention: "需要响应",
      other: "其他",
      all: "全部",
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
