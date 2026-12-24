Dogear gives you one sidebar inbox for agent chats and workspaces across connected Paseo hosts. Opening a reply leaves it in **Inbox**. If you get pulled away, you can find it there even after the unread dot disappears.

## Follow up on a chat

Choose **Dogear** in the sidebar or in **Settings → Sidebar → Sidebar view**. Choose **« Back** to return to Paseo’s native sidebar. Hover over an action to preview what it does. The inbox starts with all available top-level chats awaiting a decision, including older read chats.

- **Active** shows work in progress. When an agent answers a new request, its chat returns to **Inbox**.
- **Snooze** puts a chat in **Later** until the time you choose. It returns while the sidebar is open or the next time you open it. A permission request brings it back early.
- **Mark done** checks off the current request. You can undo the action, move the chat back from **Done**, or ask a follow-up.

Switch to **Workspaces** to expand a project or handle its pending chats together. Bulk actions respect the host filter and skip running chats and permission requests. Use Paseo’s search above Dogear to find a chat. The filter menu can include subagents. On the installation host, you can also act just above the chat composer.

## Setup and data

Use Paseo 0.22.4 or later on the client and daemon. Install on one host your devices share. Authorized clients connected to that installation share decisions. Independent installations keep separate lists. No extra accounts, tokens or external programs are needed.

Dogear reads agent and workspace summaries, host labels, status and the latest user prompt time. It saves host and agent IDs, the prompt time, an optional snooze deadline and an error flag in the installation host’s plugin settings. It does not request transcripts, send prompts, contact external services, approve actions or archive chats.

Snooze uses local time and sends no system alerts. Automated turns with no new question usually keep your previous decision. Offline hosts or incomplete data can limit the list.
