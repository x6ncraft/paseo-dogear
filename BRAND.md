# Dogear · 折角

**Pick up where you left off.**
**被打断的会话，留个折角。**

A folded corner marks a page you’ve seen and mean to come back to. Opening a conversation changes its read state. Only the person following up can say when the work is done.

## Voice

Name the tool before asking someone to remember its name. Describe it as a multi-host agent inbox for the Paseo sidebar. In Chinese, use “Paseo 多主机会话跟进侧栏” so the follow-up purpose is unmistakable at first glance. Keep the wordmark short in the app (`Dogear` / `Dogear · 折角`).

Write Chinese UI copy like a calm, direct tool built by a daily Paseo user—plain spoken verbs, no rhyming slogans, no coy anthropomorphism, and no corner brackets (`「」`) inside action buttons. Keep the four lanes crisp: **待处理**, **进行中**, **稍后** and **已完成**.

Use the exact same verb roots across hover tooltips, the phone sheet, the composer pill and undo cards:
- **Fold for later** → **Folded for later** (with return time) · Chinese: **稍后处理** → **已设为稍后处理**（附返回时间）
- **Mark done** → **Marked done** · Chinese: **标为完成** → **已标为完成**
- **Move to Inbox** → **Moved to Inbox** · Chinese: **放回待处理** → **已放回待处理**

Each decision covers the current turn only. Reading a reply leaves the follow-up choice with you; asking a next question brings the new reply back to Inbox (**待处理**).

## Artwork

The orange page corner doubles as a floppy ear. Use the [color logo](assets/icon.png) for the store listing. In [client/brand.ts](client/brand.ts), tune the color mark in two optical sizes: a crisp small-scale mark (`15–21px`) for the sidebar header, launcher row and sheet header, and the full-proportion resting pup with a closed eye (`42px`) reserved exclusively for the caught-up empty state.

Keep operational chrome quiet and native to Paseo’s theme: use the monochrome round-clock folded page (`16px` desktop / `19px` mobile) for **Fold for later** (**稍后处理**), and pair the Undo confirmation bar with the target lane’s monochrome status glyph (`CircleCheck`, `Clock3` or `Inbox`) rather than repeating the puppy mark. Reserve status colors strictly for errors, approvals and connectivity.

<details>
<summary>Original icon prompt · built-in ImageGen</summary>

```text
Use case: logo-brand. Create a SINGLE premium minimalist app icon symbol for Dogear, an independent Mac sidebar plugin that saves the page where you left off. Square edge-to-edge, full bleed FLAT very deep evergreen (#073F39) background all the way to all four square corners. One big bold centered warm ivory near-square sheet of paper with soft rounded corners, straight-on. A clever visual double meaning: its folded-down upper RIGHT paper corner in rich tangerine orange also becomes ONE floppy ear of a lovable, subtly dog-like face on the page. A simple small dark evergreen eye dot and one bold dark evergreen rounded oval nose on the left half and a tiny smile suggest a puppy looking left. Keep it incredibly spare and graphic. The face is INSIDE the paper. No separate animal. The orange folded corner / puppy ear is the star: one LARGE clean triangular flap with gently rounded tip, enough of a diagonal missing from the page above the ear to read as folded paper. The clever silhouette of an origami page + puppy is obvious even at 24px. Strong modernist editorial graphic design, humane, timeless, a little mischievous. Solid flat cut-paper shapes, geometric vector-like optical curves, extremely legible. Use only evergreen, buttery ivory and warm vivid orange. Mark occupies 74% of canvas with generous balanced margins on all sides. No letters, no type, no outlines, no patterns, no additional marks, no frame, no borders, no inset app tile, no perspective, no mockup, no gradients, no shadows, no texture, no 3D effects.
```

</details>
