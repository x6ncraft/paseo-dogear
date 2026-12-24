# Dogear · Agent inbox for Paseo

**Pick up where you left off.** Dogear is a multi-host sidebar for agent chats and workspaces. Open a reply, get interrupted, come back tomorrow. The chat is still in your inbox.

A dog-ear marks a page you’ve already read and want to return to. Dogear keeps that distinction between reading a reply and finishing a task. Snooze a chat for later or mark the current request done. Ask a follow-up and the next reply gets a fresh place in your inbox.

[中文使用说明](OVERVIEW.zh-CN.md) · [Features and data access](OVERVIEW.md) · [Name and artwork](BRAND.md) · [Paseo sidebar API](https://paseo.sh/docs/plugins/sidebar-views)

![Dogear in English, with a snooze menu and a workspace breakdown](assets/sidebar.png)

The previews render the plugin with sample chats, simulated host controls and synthetic project names.

## Try it

Use Paseo 0.22.4 or later on the desktop app and daemon. From a reviewed source checkout run

```sh
paseo plugin install "$PWD" --id dogear
paseo plugin ls dogear
```

Paseo loads local plugins directly from their folders. Keep the folder in place. Only allow trusted plugin code in the client. Choose **Dogear** in the sidebar or in **Settings → Sidebar → Sidebar view**. Choose **« Back** to return to the native list. Use Paseo’s search above the sidebar to find a conversation. Hover over a folded page, checkmark or return arrow to see what happens before you click. You can also search for **Toggle Dogear sidebar** in the Command Center.

Connect the same installation host on each device for shared decisions. The queue includes the hosts connected in that app. The extra composer pill only appears on the installing host.

## What happens to a chat

| Event | Where it goes |
| --- | --- |
| Existing or newly finished chat with no decision | Inbox |
| Read, rename or revisit | Same lane |
| Agent running or starting | Active |
| Approval requested | Inbox, even if snoozed |
| Snooze for an hour, three hours, this evening, tomorrow or next Monday | Later, then Inbox |
| Check off a chat | Done until you reopen it or ask a new question |
| New prompt after completion | Active during the turn, then Inbox |

Use **Workspaces** to open a workspace or expand its individual chats. The ellipsis menu applies to pending chats in the current filter. The sidebar offers Undo for eight seconds. You can still reopen any item later.

## Development

The plugin uses Paseo's supported runtime modules. No install step or shell command runs inside the plugin. Development uses Node.js 22.18+ and npm.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin reload dogear
```

For a quick integration check, open a finished chat, leave it, and confirm it stays in Inbox. Snooze and reopen it. Mark it done and ask a new question. Check that completion brings it back. Repeat on a second connected client and verify that bulk actions leave approval requests untouched.

### State and failure behavior

A decision belongs to the pair of host and agent IDs and the timestamp of the latest user prompt. Reading or renaming can update activity timestamps, so those are used for sorting and cache refresh only. The app reads summary pages through the Paseo SDK. A failed read keeps unverified work visible. Settings writes use a revision check and undo checks the affected records again.

Snooze deadlines use device time. The queue updates when open and catches up on return. Background jobs that keep the same user prompt retain the previous decision unless they need permission or surface a fresh error. There is no operating system alarm. Decisions remain in the host settings until cleared, overwritten or removed with the plugin.

To pause the plugin while keeping its settings, choose the default sidebar and run `paseo plugin disable dogear`. Removing the plugin can erase saved decisions. Native chats, archive and read state remain under Paseo's control.

## License

MIT. See [LICENSE](LICENSE).
