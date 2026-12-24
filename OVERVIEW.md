Dogear gives you one sidebar inbox for agent chats and workspaces across connected Paseo hosts. Opening a reply leaves it in **Inbox**. If you get pulled away, you can find it there even after the unread dot disappears.

## Follow up on a chat

Choose **Dogear** in the sidebar or in **Settings → Sidebar → Sidebar view**. Choose **« Back** to return to Paseo’s native sidebar. Hover over a chat action on desktop. On a phone, tap the ellipsis beside a chat for a menu with explanations. The inbox starts with all available top-level chats awaiting a decision, including older read chats.

- **Active** shows work in progress. When an agent answers a new request, its chat returns to **Inbox**.
- **Fold for later** puts a chat in **Later** until the time you choose. It returns while the sidebar is open or the next time you open it. A permission request brings it back early.
- **Mark done** checks off the current request. You can undo the action, move the chat back from **Done**, or ask a follow-up.

Each tab groups its chats by workspace. Select a workspace row to expand or collapse it. Use **… → Open workspace** to go there. In **Inbox**, that same menu lets you act on pending chats together, skipping approval requests.

Under **Filters**, turn off **Hide empty workspaces** to see workspaces with no chats in the current tab. Each device remembers your choice separately for all four tabs. You can also filter by host or include subagents. Use Paseo’s search to find a chat.

## Setup and data

Use Paseo 0.22.4 or later on the client and daemon. Install on one host your devices share. Authorized clients connected to that installation share decisions. Independent installations keep separate lists. No extra accounts, tokens or external programs are needed.

Dogear reads agent and workspace summaries, host labels, status and the latest user prompt time. It saves host and agent IDs, the prompt time, an optional snooze deadline and an error flag in the installation host’s plugin settings. It does not request transcripts, send prompts, contact external services, approve actions or archive chats.

Return times follow the device’s local clock. Automated turns with no new question usually keep your previous decision. Offline hosts or incomplete data can limit the list.
