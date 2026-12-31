<div align="center">
  <img src="assets/icon.png" width="84" height="84" alt="Dogear" />
  <h1>Dogear</h1>
  <p><strong>A multi-host agent inbox for Paseo. Reading a reply won’t clear it.</strong></p>
  <p>
    <a href="https://github.com/x6ncraft/paseo-dogear/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/x6ncraft/paseo-dogear/ci.yml?branch=main&style=flat-square&label=CI&color=033F39&labelColor=18181b" alt="CI" /></a>
    <a href="https://github.com/x6ncraft/paseo-dogear/releases"><img src="https://img.shields.io/github/v/release/x6ncraft/paseo-dogear?style=flat-square&color=033F39&labelColor=18181b" alt="Release" /></a>
    <a href="https://paseo.sh/plugins/x6ncraft/dogear"><img src="https://img.shields.io/badge/Paseo-%3E%3D0.22.4-FE6301?style=flat-square&labelColor=18181b" alt="Paseo >=0.22.4" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-033F39?style=flat-square&labelColor=18181b" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/platforms-Desktop%20%C2%B7%20Web%20%C2%B7%20iOS%20%C2%B7%20Android-27272a?style=flat-square&labelColor=18181b" alt="Platforms: Desktop · Web · iOS · Android" />
  </p>
  <p>
    <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="https://paseo.sh/plugins/x6ncraft/dogear">Plugin Registry</a> · <a href="#install">Install</a> · <a href="#features">Features</a> · <a href="#multi-host">Multi-host</a> · <a href="#privacy">Privacy</a> · <a href="#craft">Craft</a> · <a href="CHANGELOG.md">Changelog</a>
  </p>
</div>

<p align="center">
  <img src="docs/hero.png" width="100%" alt="Dogear — Reading isn’t finishing. Keep replies in your Paseo inbox until you decide what’s next." />
</p>

You click into an agent reply in Paseo, read two lines, and get pulled away. By the time you come back, the unread dot is gone and that unfinished follow-up is buried among read chats. **Dogear** separates *reading a reply* from *finishing a turn* across every connected Paseo host, keeping each conversation in **Inbox** until you fold it for later or mark the turn done.

| | |
| --- | --- |
| **Read ≠ Done**<br/>Opening a reply, renaming a chat, or restoring a closed tab never clears your place. Decisions cover the current turn only. | **Human-in-the-Loop First**<br/>Questions, plan confirmations (**Needs input**), and permissions (**Approval**) surface at the top, even from snoozed chats or hidden subagents. |
| **Continuous Task Timing**<br/>**Active** tracks elapsed time from your initial prompt across subagent waits and mid-turn instructions while leaving idle heartbeats quiet. | **Scheduled Runs Return**<br/>Completed scheduled runs move back from **Done** or **Later** to **Inbox** and stay queued even after you peek at the result. |
| **Steady Queue & Direct Drag**<br/>**Time queued** never jumps when you inspect a chat. Drag any group heading or chat row (or press `Alt+↑/↓`) to reorder manually. | **Multi-Host, Zero Transcripts**<br/>One 7-line host settings registration syncs decisions and manual order across desktop and phone with zero chat-body reads or network calls. |

## Install

Requires Paseo `0.22.4` or later on both the client and the daemon, with plugins enabled on the target host.

Install from the [Paseo Plugin Registry](https://paseo.sh/plugins/x6ncraft/dogear) (or search **Dogear** under **Settings → Plugins → Browse**):

```bash
paseo plugin add x6ncraft/dogear
```

Or install directly from GitHub:

```bash
paseo plugin add github:x6ncraft/paseo-dogear
```

Open **Dogear** from the launcher row at the top of the sidebar, under **Settings → Sidebar → Sidebar view**, or via the Command Center (`Cmd+K` / `Ctrl+K` → **Toggle Dogear sidebar**). Click the double up chevron at the top right to collapse back to Paseo’s native sidebar at any time.

## Features

<p align="center">
  <img src="docs/workflow.png" width="100%" alt="Who’s waiting on whom? Needs input and Approval surfacing, live Active timing, and Fold for later" />
</p>

### Turn lifecycle, human-in-the-loop & scheduled runs

Dogear tracks each turn using the latest user prompt (`lastUserMessageAt`) alongside Paseo’s completion alerts (`attentionTimestamp`), so reading, renaming, or reopening a closed tab to restore history never shifts a chat out of its lane.

| Event | Lane |
| --- | --- |
| Existing or newly finished chat with no decision for this turn | **Inbox** |
| Open, read, rename, or reopen a closed tab | Unchanged |
| Agent running, doing background work, or waiting on a same-workspace subagent | **Active** (with live elapsed timer) |
| Question, plan confirmation (**Needs input**), or permission request (**Approval**) | **Inbox** (highlighted & prioritized, even if snoozed or on a hidden subagent) |
| **Fold for later** until a chosen return time | **Later**, then automatically back to **Inbox** |
| **Mark done** for the current turn | **Done** (native Paseo read state untouched) |
| Follow-up prompt or newly completed scheduled run | **Active** while running, then **Inbox** |

- **Blocked turns surface immediately** Chats waiting on an answer or plan confirmation (**Needs input**) or a tool permission (**Approval**) move to the top of **Inbox** alongside errors. Even snoozed chats and hidden subagents surface until you respond, and completion actions lock so a blocked turn cannot be checked off by mistake.
- **Honest Active timing** **Active** counts from when you sent the prompt, continuing across same-workspace subagent waits and mid-turn steering. Scheduled runs after **Done** or **Later** and chats without a user prompt count from the current run’s start time. A running subagent keeps its same-workspace ancestor chain active even while subagents are hidden; cross-workspace activity only holds a parent active when Paseo reports a wait.
- **Scheduled replies** A new completion alert returns a chat from **Done** or **Later** to **Inbox**, and opening the reply leaves it queued. An idle heartbeat alone never holds a chat in **Active**. For schedules that spawn a fresh chat on each run, turn off **Archive on finish** so the workspace stays visible in the sidebar.

### Following subagents

With **Show subagents** off, a parent in **Active** or **Inbox** represents its same-workspace descendants. If a subagent finishes first, you still see one task. When every ancestor in that workspace is in **Done** or **Later**, an open subagent appears in **Inbox** on its own. Questions and approval requests always surface. Chats on other hosts or in other workspaces remain independent.

- **Handle the task together.** Marking the parent done or folding it for later also handles open descendants, including reused chats and stopped runs that ended in error. Busy branches and those awaiting your response are skipped. Folding leaves completed chats in **Done**.
- **Follow one branch separately.** Use **Fold for later** or **Move to Inbox** on the subagent itself. The composer pill works even when the sidebar hides the chat. Its reminder stays visible in **Later**, then in **Inbox** when due. Parent actions skip that branch until you mark the subagent done. If the parent uses it again, it follows the parent again.
- **Cancel a reminder.** Choose **Move to Inbox** on a parent in **Later** to bring back the chats folded with it. Reopening a parent from **Done** leaves completed work alone. **Undo** restores the entire change, provided none of the affected chats has changed in the meantime.

### Grouping, steady order & direct drag

<p align="center">
  <img src="assets/sidebar.png" width="100%" alt="Dogear workspace grouping and the Display popover" />
</p>

Open **Display** at the top right to customize the view per device. On desktop, the popover stays open across multiple toggles (`Esc` or click outside to dismiss).

- **Group by** **Workspace** (default; compact `30px` single-line rows with host labels on multi-host lists and item counts when collapsed), **Project** (unassigned chats under **No project**), or **None**.
- **Sort by**
  - **Time queued** (default) Steady order based on prompt time, snooze return time, or scheduled completion time. Clicking into a chat never makes the list jump.
  - **Recent activity** Follows the latest activity timestamp. Both automatic modes keep **Later** sorted by earliest return time.
  - **Manual** Drag any workspace heading, project heading, or chat row on desktop, or focus it and press `Alt+↑` / `Alt+↓`. The first move freezes the current order and switches to **Manual** automatically, saving workspace and project group ranks separately. On mobile, select **Manual** and tap `…` on a chat for **Move to top**, **Move up**, or **Move down**.
- **Host & subagents** Filter to a single machine under **Host** (showing its live connection status inline, with quiet grid-aligned offline notices and bounded host lists that keep retry controls reachable). Toggle **Show subagents** to include child chats whose parent is still active in the same workspace; cross-workspace, cross-host, and orphaned child chats appear by default.

### Hover inspection, composer pill & Undo

<p align="center">
  <img src="assets/actions.png" width="100%" alt="Hover action hints, dark theme, and the 8-second Undo bar" />
</p>

- **Zero-clutter hover cards** Pause over a workspace heading on desktop to inspect its project, host, Git branch, and directory; pause over a chat title for the full title, model, host, directory, and any pending request title.
- **8-second Undo & composer pill** Actions from the sidebar or composer pill display a shared, revision-checked **Undo** bar in the sidebar for eight seconds, noting any cascaded subagents and restoring them together. Chats on the installation host also display a Dogear status pill directly above the composer; manage chats on other connected hosts from the sidebar.

## Multi-host

> [!TIP]
> **Recommended topology: install once on one always-on host.**
> Install Dogear on your primary desktop or home/cloud server, then connect your laptops and phones to that host and trust the plugin on each client. Dogear automatically gathers chats from **every online host** connected to each device while keeping one shared **Later**, **Done**, and manual ordering board across all your screens.

- **Avoid duplicate installations** Each host where Dogear is installed maintains its own isolated settings document; separate installations do not sync with one another.
- **Offline behavior** If the installation host goes offline, the Dogear sidebar is temporarily unavailable. If another connected host goes offline, Dogear displays a quiet inline offline notice while keeping the rest of your queue interactive.
- **Local snooze clock** **Fold for later** deadlines use the local clock of the device where you set them.

## Privacy

Dogear is designed for daily use across personal and work machines with a minimal, auditable trust surface:

| Boundary | Exact behavior |
| --- | --- |
| **7-line server entry** | [`index.server.ts`](index.server.ts) only calls `server.registerSettings(board)`. Zero RPCs, zero lifecycle hooks, zero subprocesses, zero filesystem reads, and zero network requests. |
| **Metadata only** | Reads chat/workspace/project summaries, host names, status, turn start times, pending request types and titles, `lastUserMessageAt`, and `attentionTimestamp` via Paseo’s SDK. **Never reads chat transcripts or message bodies.** |
| **Scoped persistence** | The installation host stores host/chat/workspace/project IDs, prompt and alert timestamps, snooze deadlines, error flags, and manual order (including IDs from other connected hosts). Each device stores its own grouping, sorting, and filters. |
| **Non-invasive** | Never sends prompts, approves permissions, alters Paseo’s native read state, or archives chats. |

> [!NOTE]
> Filtering by **Host** narrows what is displayed in the current view; Dogear continues to read summaries from all online hosts connected to your Paseo client so tab counters and returning turns stay accurate.

## Craft

<p align="center">
  <img src="docs/craft.png" width="100%" alt="Less noise, more room — earlier build vs today on a 16 / 40 / 16 px alignment grid" />
</p>

Dogear grew out of juggling eight agents across two Macs, glancing at a reply right as an interruption hit, and losing the thread once the unread dot vanished. Multiple rounds of live-device critique shaped `v0.3.0`:

- **Subtraction for peripheral scanning** Early builds rendered model IDs on a second line, permanent `Done` totals, horizontal divider rules between groups, and repeated parent project badges on every workspace. Live use exposed all four as visual noise. Removing them brought workspace rows down to a single `30px` line, hid zero badges and `Done` totals, and replaced divider lines with a `12px / 2px` open-vs-collapsed spacing rhythm.
- **A strict `16 / 40 / 16 px` grid** Chevrons, project badges, quiet `14px` provider marks (`0.72` resting opacity), header buttons, and offline/retry rows lock to two clean left axes that hold down to `238px` narrow sidebars while preserving `44pt+` touch targets on mobile.
- **Restrained brand personality** The orange folded page corner in [`client/brand.ts`](client/brand.ts) doubles as a puppy’s floppy ear (see [`BRAND.md`](BRAND.md)), tuned in two optical sizes: a crisp `15–21px` UI mark and a `42px` full-proportion sleeping puppy reserved exclusively for the moment **Inbox**, **Active**, and **Later** are all clear.

<details>
<summary><strong>Development & Local Testing</strong></summary>

Dogear uses Node.js `22.18+`, npm, and Paseo’s supported runtime modules (`react`, `react-native`, `@tanstack/react-query`, `zod`, `@getpaseo/plugin`) with no build scripts or third-party runtime dependencies.

```bash
npm ci --ignore-scripts
npm run typecheck
npm test
```

Install and hot-reload from a local checkout on a development host:

```bash
paseo plugin install "$PWD" --id dogear
paseo plugin reload dogear
paseo plugin ls dogear
```

To pause Dogear while preserving saved host decisions, switch back to Paseo’s default sidebar and run `paseo plugin disable dogear` (`paseo plugin remove dogear` deletes saved plugin settings on that host). See [`OVERVIEW.md`](OVERVIEW.md) for the registry listing copy and [`BRAND.md`](BRAND.md) for voice and artwork guidelines.

</details>

---

<p align="center">
  <a href="LICENSE">MIT</a> © <a href="https://github.com/x6ncraft">x6ncraft</a>
</p>
