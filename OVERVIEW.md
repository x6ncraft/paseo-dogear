You open an agent reply and get interrupted. When you come back, the unread dot is gone. **Dogear** keeps the chat in **Inbox** across connected Paseo hosts until you fold it for later or mark the request done.

## Follow up on a chat

Choose **Dogear** at the top of the sidebar, under **Settings → Sidebar → Sidebar view**, or in the Command Center. Use the double up chevron at the top right to return to the default sidebar. Your first inbox includes older top-level chats that you’ve already read.

On desktop, hover over a chat to reveal its actions. Pause over the title to see the model, host, directory and any pending request, or hover over a workspace heading for its project, host, branch and directory. On a phone, tap the ellipsis beside a chat. The Dogear pill above the composer appears only in chats on the installation host. Manage chats from other hosts in the sidebar.

- **Fold for later** moves a chat to **Later** until your chosen time. It returns to **Inbox** while the sidebar is open or when you next open it. Chats awaiting an answer or plan confirmation (**Needs input**) or a permission grant (**Approval**) stay highlighted in **Inbox** and cannot be folded or marked done until resolved, even if they were snoozed or belong to a hidden subagent.
- **Mark done** completes the current turn and preserves Paseo’s read state. Ask a follow-up and the chat moves to **Active**, then back to **Inbox** when the agent answers. The timer starts when you send the request and keeps running across subagent waits.
- **Move to Inbox** brings a chat back from **Later** or **Done**. The sidebar offers **Undo** for eight seconds after you change a chat’s status.

## Following subagents

With **Show subagents** off, the parent represents work in the same workspace while it’s in **Active** or **Inbox**. If the parent and every chat above it are in **Done** or **Later**, a subagent with work in **Inbox** appears on its own. Requests for input or approval always appear.

**Mark done** and **Fold for later** also apply to open subagents in the same workspace, including reused chats and stopped runs that ended in error. They skip busy branches and chats waiting for you. Folding leaves completed chats in **Done**. Cancel a parent’s reminder with **Move to Inbox** to bring back the subagents folded with it. Reopening a completed parent leaves completed work alone. **Undo** restores the whole change.

To follow a subagent separately, use **Fold for later** or **Move to Inbox** on that chat. You can do this from the composer pill even if the sidebar hides the chat. Its reminder stays visible in **Later**, then in **Inbox** when due. Parent actions leave that branch alone until you mark the subagent done. The next time the parent uses it, they move together again.

## Display

Open **Display** at the top right. On desktop, adjust several settings, then click outside or press `Esc`. Use Paseo’s search above the sidebar to find a chat.

- **Workspace** is the default, with one line per chat. Multi-host lists label each workspace with its host, and collapsed groups show their chat count. Choose **Project** to group related workspaces together, with unassigned chats under **No project**. Choose **None** for a flat list.
- **Time queued** puts the newest requests and returning chats first. Reading and renaming leave them in place. **Recent activity** uses the latest activity time. Both prioritize input requests, approvals and errors, and sort **Later** by earliest return time.
- Drag a workspace heading, project heading or chat on desktop, or focus it and press `Alt+↑` or `Alt+↓`. Moving an item switches to **Manual** automatically. New groups and chats appear first. On phones, choose **Manual** and tap a chat’s ellipsis for **Move to top**, **Move up** and **Move down** within its group.
- Use **Host** to filter by machine. Turn on **Show subagents** to include chats whose parent is still active in the same workspace. Chats started from another workspace or host and chats with archived parents appear by default.

## Devices and data

Use Paseo 0.22.4 or later on the client and daemon. Dogear runs on desktop, web, iOS and Android with no external accounts, API tokens or extra tools.

**Install Dogear on one always-on host** (your main desktop or a server), then connect your computers and phones to it and trust the plugin on each device. The sidebar gathers chats from every online host connected to that device, while all devices share **Later**, **Done** and manual ordering.

Avoid installing Dogear on multiple hosts, as separate installations keep separate records. If the installation host goes offline, the Dogear sidebar is temporarily unavailable. Chats from other offline hosts may be missing or out of date.

Return times use your device’s local clock. Scheduled or automated runs move a chat through **Active** and back to **Inbox** when Paseo reports a new completion, even if the chat was in **Done** or **Later**. An idle heartbeat alone doesn’t keep a chat in **Active**. For schedules that create a new chat each time, turn off **Archive on finish** to keep the workspace in the sidebar.

Dogear reads chat, workspace and project summaries, host names, agent status, turn start times, pending request types and titles, the latest user prompt time (`lastUserMessageAt`) and Paseo’s alert time (`attentionTimestamp`). The installation host stores host, chat, workspace and project IDs, prompt and alert timestamps, return times, error flags and the manual order, including entries for chats on other connected hosts. Each device stores its own grouping, sorting and filters.

Filtering by host only narrows what is shown. Dogear continues to read summaries from all online hosts through Paseo.

Dogear never reads chat transcripts, connects to outside services, sends messages, grants permissions or archives chats.
