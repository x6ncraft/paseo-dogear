Open Loop puts conversations from connected Paseo hosts in a single review queue. Reading a reply leaves the chat in Inbox. A checkmark finishes the current request. A clock moves it to Later until the time you pick. A new question brings the chat back through Active to Inbox.

## Using the sidebar

Choose Open Loop in the sidebar or under Settings → Sidebar → Sidebar view. The panel icon switches back to the default view. Chats groups work by state. Workspaces preserves pinned workspaces at the top and lets you snooze or finish their pending chats together. A batch skips active chats, permission requests and anything outside your filters. Search covers titles, hosts, workspaces and models.

Existing top-level chats start in Inbox or Active, including older read chats. Background helpers are hidden. The filter menu can include subagents. A pill above the composer on the installation host offers the same actions. Undo a sidebar action straight away or reopen an item from Later or Done.

## Setup and data

Requires Paseo 0.22.4 or newer on the app and daemon. Uses Paseo's React Native surfaces and its existing host connections. No account, token, external program or additional service is needed. Install on one host shared by your devices. Independent installations keep separate queues.

The plugin reads agent and workspace summaries, host labels, state and the last user prompt timestamp. It stores host and agent IDs, the prompt timestamp, an optional wake time and an error flag in the installation host's settings. Authorized clients of that installation share decisions. The plugin never requests transcripts, sends prompts, calls external services, approves permissions or archives chats.

Snooze uses local time and returns chats to the queue while running or on the next open. There are no system notifications. Automated turns without a new user prompt do not automatically undo a decision. Offline hosts and incomplete data can limit the list.
