# Dogear

English · [简体中文](README.zh-CN.md) · [Changelog](CHANGELOG.md) · [Listing overview](OVERVIEW.md) · [Brand & voice](BRAND.md)

**Pick up where you left off.**

You click into an agent reply in Paseo, read two lines, and get pulled away. By the time you come back, the unread dot is gone, and that unfinished follow-up is buried among read chats.

A dog-ear marks a page you have already seen and mean to return to. **Dogear** brings that distinction between *reading a reply* and *finishing a turn* into Paseo’s sidebar across every connected host. Opening a chat never clears it from **Inbox**. It stays put until you fold it for later or mark the current request done.

![Dogear in English, showing workspace grouping and the Display menu](assets/sidebar.png)

## Install

Requires Paseo `0.22.4` or later on both the client and the daemon (with plugins enabled on the target host).

Install directly from GitHub

```bash
paseo plugin add github:x6ncraft/paseo-dogear
```

Or install from the Paseo plugin registry once listed

```bash
paseo plugin add x6ncraft/dogear
```

Open **Dogear** from the launcher row at the top of the sidebar, via **Settings → Sidebar → Sidebar view**, or from the Command Center (`Cmd+K` / `Ctrl+K` → **Toggle Dogear sidebar**). Click the double up chevron at the top right to return to Paseo’s native sidebar at any time.

**Install Dogear on one always-on host** (your main desktop or a server), then connect your computers and phones to it and trust the plugin on each device. The sidebar gathers chats from every online host connected to that device, while all devices share **Later**, **Done** and manual ordering.

Avoid installing Dogear on multiple hosts, as separate installations keep separate records. If the installation host goes offline, the Dogear sidebar is temporarily unavailable.

## How a chat moves through Dogear

Each decision covers the current turn. Dogear checks the timestamps of the latest user prompt and Paseo’s completion alerts, so reading or renaming a chat leaves it in place.

| Event | Lane |
| --- | --- |
| Existing or newly finished chat with no decision for this turn | **Inbox** |
| Open, read, rename, or revisit | Unchanged |
| Agent starting, running, doing background work, or waiting on a same-workspace subagent | **Active** (with elapsed task time) |
| Question, plan confirmation (**Needs input**), or permission request (**Approval**) | **Inbox** (highlighted, even if snoozed or on a hidden subagent) |
| **Fold for later** until a chosen return time | **Later**, then automatically back to **Inbox** |
| **Mark done** for the current turn | **Done** (native Paseo read state untouched) |
| Follow-up prompt or scheduled run after marking done | **Active** while running, then **Inbox** |

### Human-in-the-loop & live activity

- **Blocked turns surface immediately** When an agent asks a question, waits for plan confirmation (**Needs input**), or requests tool permission (**Approval**), Dogear highlights the chat in **Inbox**. **Time queued** and **Recent activity** put these chats and errors first. Even snoozed chats and otherwise hidden subagents surface until you respond, and completion actions lock so a blocked turn cannot be checked off by mistake.
- **Task timing** **Active** counts from the time you sent the request, including time spent waiting for subagents. When the agent resumes, the timer keeps running. If you add instructions mid-turn, the timer keeps the earlier start. Automatic runs after **Done** or **Later** and chats without a user request use the current run’s start time.
- **Scheduled replies** When Paseo reports a new completion, Dogear returns the chat to **Inbox** even if you marked it done or folded it for later. Reading the reply leaves it there. An idle heartbeat alone doesn’t keep a chat in **Active**. For schedules that create a new chat each time, turn off **Archive on finish** to keep the workspace in the sidebar.
- **Waiting for subagents** A running subagent keeps its ancestor chain in **Active** within the same workspace even while subagents are hidden. Cross-workspace activity only keeps a parent active when Paseo reports a wait.

### Grouping, steady order & direct drag

Open **Display** at the top right to tailor the view per device. On desktop, the popover stays open while you toggle multiple options (`Esc` or click outside to close).

- **Group by** **Workspace** (default) uses single-line rows with host labels on multi-host lists and chat counts when collapsed. Choose **Project** to group chats by project, with unassigned chats under **No project**, or **None** for a flat list.
- **Sort by**
  - **Time queued** (default) Sorts by prompt time, snooze return time, or the time a scheduled run finished. Clicking into a chat or renaming it never makes the list jump.
  - **Recent activity** Sorts by the latest activity timestamp. Both automatic modes sort **Later** by the earliest return time.
  - **Manual** On desktop, drag any workspace heading, project heading, or chat row directly, or focus a row and press `Alt+↑` / `Alt+↓`. Your first move freezes the visible order and switches to **Manual** automatically, storing workspace and project group ranks separately. On mobile, select **Manual** and tap `…` on a chat for **Move to top**, **Move up**, or **Move down**.
- **Host & subagents** Narrow to a single machine under **Host**, or toggle **Show subagents** to include child chats whose parent is still active in the same workspace (cross-workspace, cross-host, and orphaned child chats appear by default).
- **Hover inspection & Undo** Pause over a workspace heading for the project, host, branch and directory. Hover over a chat for its full title, model, host, directory and pending request title. Changing a chat’s status in the sidebar shows an 8-second **Undo** bar. The Dogear pill above the composer appears only in chats on the installation host. Use the sidebar to manage chats on other hosts.

![Hover hints, dark theme, and the Undo confirmation bar](assets/actions.png)

## Data & privacy boundary

Filtering by host only narrows what is shown. Dogear continues to read summaries from all online hosts through Paseo.

- **7-line server entry** [`index.server.ts`](index.server.ts) only registers the Zod-validated `decisions` settings schema on the host. It registers **no RPCs, no lifecycle hooks, no subprocesses, no filesystem readers, and no network requests**.
- **Metadata only** The client reads chat, workspace, and project summaries, host names, status, turn start times, pending request types and titles, the latest prompt time (`lastUserMessageAt`), and the alert time (`attentionTimestamp`) via Paseo’s SDK. It never requests chat transcripts or message bodies.
- **Saved settings** The installation host stores host, chat, workspace, and project IDs, prompt and alert timestamps, return times, error flags, and manual ordering, including entries for chats on other connected hosts. Each device stores its own grouping, sorting, and filters.
- **User control** Dogear never sends prompts, approves permissions, mutates Paseo’s native read state, or archives chats.

## Craft & iteration

Dogear started from a real daily frustration. While juggling eight agents across a desktop and laptop, I would glance at a reply and lose track once the unread indicator vanished. Several rounds of live-device testing shaped `0.3.0`.

- **A quieter list** Early iterations showed model IDs on a second line, permanent `Done` totals, horizontal divider lines between groups, and repeated project badges on every workspace. Real-world use exposed all four as visual noise. Removing them brought row height down to `30px` in workspace view, hid zero counts and `Done` totals, and replaced divider lines with a `12px / 2px` open-vs-collapsed spacing rhythm.
- **A strict `16 / 40 / 16` grid** Chevrons, project badges, quiet `14px` provider icons (`0.72` resting opacity), and chat titles align on fixed columns even in a `238px` sidebar. Touch devices use taller rows.
- **The folded ear** The orange folded page corner in [`client/brand.ts`](client/brand.ts) doubles as a puppy’s floppy ear, tuned in two optical sizes (`15–21px` for chrome and `42px` for the full-proportion sleeping pup). Operational buttons and undo receipts stay monochrome and theme-native so the sleeping puppy appears only when **Inbox**, **Active**, and **Later** are genuinely clear.

## Development

Uses Node.js `22.18+`, npm, and Paseo’s supported plugin runtime modules (`react`, `react-native`, `@tanstack/react-query`, `zod`, `@getpaseo/plugin`).

```bash
npm ci --ignore-scripts
npm run typecheck
npm test
```

Install and reload from a local checkout during development

```bash
paseo plugin install "$PWD" --id dogear
paseo plugin reload dogear
paseo plugin ls dogear
```

To pause Dogear while keeping your saved host decisions, switch back to Paseo’s default sidebar and run `paseo plugin disable dogear` (`paseo plugin remove dogear` deletes the plugin’s saved settings on that host).

## License

MIT. See [LICENSE](LICENSE).
