# Changelog

All notable changes to **Dogear** are documented in this file.

## 0.3.2 - 2026-12-31

### Fixed
- Reused subagents now follow their parent again, even after a previous completion, a follow-up or a stopped run that ended in error. With **Show subagents** off, open work appears separately in **Inbox** when all its ancestors in the same workspace are done or folded.
- A subagent you move to **Inbox** or fold separately stays visible and keeps its own decision until you mark it done. The composer pill lets you do this even for a hidden subagent.
- Moving a parent from **Later** to **Inbox** also cancels reminders inherited from it. Reopening a completed parent preserves completed work. **Undo** restores the whole batch or leaves it untouched if a chat has changed.

## 0.3.1 - 2026-12-27

### Added
- **Same-workspace subagent cascade** Apply **Mark done** and **Fold for later** on a parent chat to its idle, unblocked descendants in the same workspace (even while subagents are hidden), while preserving cross-workspace or cross-host chats and any subagent that is active, blocked, in error, or carrying its own decision. **Move to Inbox** still moves only the selected chat.
- **Shared atomic Undo** Share the 8-second **Undo** bar across sidebar and composer pill actions, show the number of cascaded subagents, and restore the parent and its updated descendants together.

### Fixed
- **Active** now times automatic wake-ups from the current run, even if an earlier reply is still in **Inbox**. The clock keeps running while subagents work and when the parent resumes.
- Reconcile untouched, promptless same-workspace subagents under parents already marked **Done** or **Later** in `0.3.0` once host snapshots verify, keeping old child threads out of **Inbox** when enabling **Show subagents** while still surfacing any future prompt, scheduled reply, or error.

## 0.3.0 - 2026-12-24

### Added
- **Human-in-the-loop surfacing** Distinguish pending questions and plan confirmations (**Needs input**) from permission prompts (**Approval**), highlight blocked chats in **Inbox** even when snoozed or running inside a hidden subagent, and lock completion actions until resolved.
- **Live Active tracking** Track elapsed task time across turns in **Active** and keep parent chats active while same-workspace subagents or host background tasks are still running.
- **Flexible Display popover** Group chats by **Workspace** (default), **Project** (with **No project** fallback), or **None**. Sort by steady **Time queued** (default), **Recent activity**, or **Manual**. Filter by **Host** and toggle **Show subagents** while keeping cross-workspace and orphaned child chats visible by default.
- **Direct reordering across devices** Drag whole chat rows, workspace headings, or project headings on desktop (or use `Alt+↑` / `Alt+↓`) with automatic freeze-to-Manual and separate workspace/project group ranks synced through the host board. Reorder via **Move to top**, **Move up**, and **Move down** in the mobile action sheet.
- **Hover inspection cards** Pause over workspace headings or chat titles on desktop to inspect full titles, models, hosts, branches, shortened paths, and pending request titles without adding row clutter.

### Changed
- **Scheduled replies** Return chats from **Done** or **Later** to **Inbox** when Paseo reports a new completion, even without a new prompt. Keep the reply queued after it’s read and leave idle heartbeats out of **Active**.
- **High-density `16 / 40 / 16` sidebar grid** Streamline workspace view into `30px` single-line rows, replace inter-group divider lines with `12px / 2px` open-vs-collapsed spacing, slim the lane switcher to a single-row tab bar (omitting **Done** totals and zero counts), and keep the desktop **Display** menu open across multiple toggles.
- **Two-scale optical artwork & quiet chrome** Tune separate small-scale (`15–21px`) and resting (`42px`) color marks, refine monochrome desktop/mobile folded-clock icons, use target-lane status glyphs in the Undo bar, and collapse to Paseo’s native sidebar with a compact top-right double up chevron.
- **Bilingual UI & docs** Rewrite Simplified Chinese (`zh-CN`) copy end-to-end with plain spoken action verbs (**稍后处理** / **标为完成** / **放回待处理**) and aligned store/overview documentation.

### Fixed
- Reopening a closed tab now keeps the chat in its lane while Paseo restores its history. Its workspace stays visible and its parent no longer briefly appears in **Active**.

## 0.2.0 - 2026-12-24

### Added
- **Dogear brand & bilingual support** Introduce the **Dogear · 折角** identity, folded-ear puppy icon, English and Simplified Chinese (`zh-CN`) translations, Command Center keywords, and localized previews.
- **Action hints & Undo** Add non-clipping desktop hover hints, a monochrome folded-clock snooze icon, and an 8-second **Undo** confirmation card with cross-device revision safety.

## 0.1.0 - 2026-12-24

### Added
- **Cross-host turn-scoped queue** Initial Paseo sidebar view, launcher counter, and composer status pill keying **Inbox**, **Active**, **Later**, and **Done** decisions to `(hostId, agentId, lastUserMessageAt)` via host-scoped plugin settings.
