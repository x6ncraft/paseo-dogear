# Dogear · Agent inbox for Paseo

**Pick up where you left off.** Dogear is a multi-host sidebar for agent chats and workspaces. Open a reply, get interrupted, come back tomorrow. The chat is still in your inbox.

A dog-ear marks a page you’ve already read and want to return to. Dogear keeps that distinction between reading a reply and finishing a task. Fold a chat for later or mark the current request done. Ask a follow-up and the next reply gets a fresh place in your inbox.

[中文使用说明](OVERVIEW.zh-CN.md) · [Features and data access](OVERVIEW.md) · [Name and artwork](BRAND.md) · [Paseo sidebar API](https://paseo.sh/docs/plugins/sidebar-views)

![Dogear in English, with workspace groups and the Display menu](assets/sidebar.png)

These previews run Dogear’s sidebar with sample chats, workspace names and host data. Provider icons match Paseo 0.22.4 on desktop.

## Try it

Use Paseo 0.22.4 or later on the client and daemon. From a reviewed source checkout run

```sh
paseo plugin install "$PWD" --id dogear
paseo plugin ls dogear
```

Paseo loads local plugins directly from their folders. Keep the folder in place. Only allow trusted plugin code in the client. Choose **Dogear** in the sidebar or in **Settings → Sidebar → Sidebar view**. Use the double up chevron at the top right to return to the native list. Use Paseo’s search above the sidebar to find a conversation. Hover over the clock with a folded corner, checkmark or return arrow to see what happens before you click. You can also search for **Toggle Dogear sidebar** in the Command Center.

Connect the same installation host on each device for shared decisions. The queue includes the hosts connected in that app. The extra composer pill only appears on the installing host.

## What happens to a chat

| Event | Where it goes |
| --- | --- |
| Existing or newly finished chat with no decision | Inbox |
| Read, rename or revisit | Same lane |
| Agent starting, running or waiting on a task | Active |
| Answer, plan confirmation or approval requested | Inbox, even if snoozed |
| Fold for later and choose a return time | Later, then Inbox |
| Check off a chat | Done until you reopen it or ask a new question |
| New prompt after completion | Active during the turn, then Inbox |

A running subagent keeps its parents in **Active** within the same workspace, even when the subagent is hidden. Background work and waits reported by the host also count. A child in another workspace does not activate its parent on its own. **Active** shows elapsed time for the running turn. When no start time is available, waiting chats use the prompt time or the earliest running child’s start in the same workspace. The client otherwise measures from first observation. Questions, confirmations and approvals stay highlighted in **Inbox** until resolved, even on hidden subagents. New errors also surface there.

## Organize the queue

**Display** defaults to **Workspace** with one line per chat. Every workspace heading shows its host on multi-host lists. A single-host filter hides those labels. Collapse a group to see its count. Hover over a chat title on desktop for the full title, model, host, directory and pending request title. Hover over a workspace for its project, host, branch and directory. **Project** and **None** show the workspace below the title. On desktop, change multiple settings and press `Esc` or click outside to dismiss the menu.

Filter by **Host** or enable **Show subagents** to include chats with a live parent in the same workspace. Chats from other workspaces or hosts and those with an archived parent appear by default. The launcher uses the same filters.

**Time queued** uses the latest user prompt time or the time a snooze expired. Reading or renaming leaves the chat in place. **Recent activity** follows the most recent activity. Both show input requests, approvals and errors first and sort **Later** by the next deadline.

On desktop, drag a workspace heading, project heading or chat, or focus it and press `Alt+↑` or `Alt+↓`. The first move preserves the current order and switches to **Manual**. Workspace and project orders are saved separately. Chats move within their group or across the flat list. New groups and chats appear first. On phones, choose **Manual** and use the ellipsis to move a chat up, down or to the top.

The sidebar offers **Undo** for eight seconds after a decision. Use **Move to Inbox** to bring a chat back later.

![Fold, mark done and undo](assets/actions.png)

## Development

The plugin uses Paseo's supported runtime modules. No install step or shell command runs inside the plugin. Development uses Node.js 22.18+ and npm.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin reload dogear
```

For a quick integration check, open a finished chat, leave it, and confirm it stays in Inbox. Choose **Fold for later** and bring it back. Mark it done and ask a new question. Check that completion brings it back. Repeat on a second connected client and check that the manual order follows the host while grouping and filters stay on each device. Check that an approval blocks folding or completing a chat.

### State and failure behavior

A decision belongs to the pair of host and agent IDs and the timestamp of the latest user prompt. Reading or renaming can update activity timestamps, so those are used for sorting and cache refresh only. The app reads summary pages through the Paseo SDK. A failed read keeps unverified work visible. Settings writes check the current revision. Undo verifies the affected records again. The v1 host document defaults missing `order` and `groupOrder` arrays to empty lists. Reordering preserves decisions and filtered or offline entries. The original device document now stores display preferences and ignores obsolete per-tab flags.

Snooze deadlines use device time. The queue updates when open and catches up on return. Background jobs that keep the same user prompt retain the previous decision unless they need permission or surface a fresh error. Decisions remain in the host settings until cleared, overwritten or removed with the plugin.

To pause the plugin while keeping its settings, choose the default sidebar and run `paseo plugin disable dogear`. Removing the plugin can erase saved decisions. Native chats, archive and read state remain under Paseo's control.

## License

MIT. See [LICENSE](LICENSE).
