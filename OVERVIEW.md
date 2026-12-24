You open an agent reply and get interrupted. When you come back, the unread dot is gone. **Dogear** keeps the chat in **Inbox** across connected Paseo hosts until you fold it for later or mark the request done.

## Follow up on a chat

Choose **Dogear** at the top of the sidebar, under **Settings → Sidebar → Sidebar view**, or in the Command Center. Use the double up chevron at the top right to return to the default sidebar. Your first inbox includes older top-level chats that you’ve already read.

On desktop, hover over a chat to reveal its actions. Pause over the title to see the model, host, directory and the title of any pending request. Hover over a workspace heading for its project, host, branch and directory. On a phone, tap the ellipsis beside the chat. The Dogear pill above the composer appears only in chats on the installation host. Use the sidebar to manage chats on other hosts.

- **Fold for later** moves a chat to **Later** until your chosen time. It returns to **Inbox** while the sidebar is open or when you next open it. Chats awaiting an answer or plan confirmation (**Needs input**) or a permission grant (**Approval**) stay highlighted in **Inbox** and cannot be folded or marked done until resolved, even if they were snoozed or belong to a hidden subagent.
- **Mark done** closes the current request and preserves Paseo’s read state. Ask a follow-up and the chat moves to **Active**, then back to **Inbox** when the agent answers. The timer starts when you send the request and keeps counting while the agent waits for subagents and resumes work.
- **Move to Inbox** brings a chat back from **Later** or **Done**. The sidebar offers **Undo** for eight seconds after a change.

## Display

Open **Display** at the top right. On desktop, adjust several settings, then click outside or press `Esc`. Use Paseo’s search above the sidebar to find a chat.

- **Workspace** is the default, with one line per chat. Multi-host lists label each workspace with its host, and collapsed groups show their chat count. Choose **Project** to group related workspaces together, with unassigned chats under **No project**. Choose **None** for a flat list.
- **Time queued** puts the newest requests and returning chats first. Reading and renaming leave them in place. **Recent activity** uses the latest activity time. Both prioritize input requests, approvals and errors, and sort **Later** by earliest return time.
- Drag a workspace heading, project heading or chat on desktop, or focus it and press `Alt+↑` or `Alt+↓`. Moving an item switches to **Manual** automatically. New groups and chats appear first. On phones, choose **Manual** and tap a chat’s ellipsis for **Move to top**, **Move up** and **Move down** within its group.
- Use **Host** to filter by machine. Turn on **Show subagents** to include chats whose parent is still active in the same workspace. Chats started from another workspace or host and chats with archived parents appear by default.

## Devices and data

Use Paseo 0.22.4 or later on the client and daemon. Dogear runs on desktop, web, iOS and Android with no external accounts, API tokens or extra tools.

**Install Dogear on one always-on host** (your main desktop or a server), then connect your computers and phones to it and trust the plugin on each device. Each sidebar automatically gathers chats from all online hosts connected to that device. All devices share **Later**, **Done** and manual ordering.

Avoid duplicate installations because their records don’t sync. If the installation host goes offline, the Dogear sidebar is temporarily unavailable. Chats from other offline hosts may be missing or out of date.

Return times use your device’s local clock. Automated runs with no new question keep the previous decision unless they need your response or produce a new error.

Dogear reads chat, workspace and project summaries, host names, agent status, turn start times, the type and title of pending requests, and the latest user prompt time. The installation host stores host, chat, workspace and project IDs, prompt timestamps, return times, error flags and the manual order. Each device stores grouping, sorting and filters.

The host filter changes what you see. Dogear still reads chat summaries from all online hosts through Paseo. The installation host also stores decisions and ordering identifiers for chats on other hosts.

Dogear never reads chat transcripts, connects to outside services, sends messages, grants permissions or archives chats.
