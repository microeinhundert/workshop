---
name: flux-person-compose-studio
description: Use Studio for FLUX person-in-scene compositions, revisions, repeats, saved work and all follow-ups until the user explicitly leaves Studio. Never use another image provider.
---

# FLUX Person Compose Studio

Use Studio’s [MCP cards](references/rich-chat-ui.md) wherever available. Only Studio may generate or edit images. If a tool is missing, look it up by name, then report the blocker if unavailable. Keep credentials, asset URLs, raw payloads and image bytes out of chat.

## What does the user want?

Start with `compose_status`. Resolve the current draft with `compose_draft_state`, a version with `compose_history`, or a group member with `compose_group_status`. Clarify ambiguous targets before acting. For creations and edits, read `compose_stage_catalog` once per chat.

- **View or manage** → Use the returned `libraryUrl` or `compose_generations`. Delete only the explicitly selected image, group or draft. Report success only on `deleted:true`.
- **Status, resume or duplicate callback** → Recover the existing operation and any hold. For a status check or attempted submission, [track it](references/generation-rules.md). Otherwise resume the saved stage. Resume alone never authorizes payment.
- **Repeat unchanged** → [Repeat](references/generation-rules.md) the selected Ready image.
- **Change a finished image** → Call `compose_edit` once on the selected Ready member. Keep its child ID through retries. Apply the change on that child, preserving all unaffected version choices, references and resolution. Use the shared steps under **Build the image**.
- **New or unfinished composition** → Use `compose_create` only for a new draft. For a [snapshot scene](references/snapshot-scenes.md), attach it first. Follow the draft below.

## What does the draft need?

On entry and after each stage answer, branch on the returned `awaiting` and `nextStage`.

- **result** → [Track lastJob](references/generation-rules.md).
- **user** → Use the [draft card or one question](references/rich-chat-ui.md). Save an answer already given and continue. Otherwise wait for the user.
- **assistant** → Build the image now. In Surprise me, resolve remaining creative decisions from the photos and preferences in catalog order. Walk through uses the user’s answers.

## Build the image

If several images were requested without a count, ask for it first. Run these steps in order for every creation and edit. Continue in this turn until blocked, held or submitted.

1. Inspect the current saved pixels and `referenceMap`. Resolve [pose](references/pose-recommendations.md), [hair fall](references/hair-fall-recommendations.md) and any [named product](references/product-references.md). Recheck tags after reference changes.
2. Write the [complete caption and measured layout](references/flux31-image-prompting.md). For edits, replace conflicting details throughout the selected version. Never send a delta or use generated output as input.
3. Save outstanding answers, prompt, boxes and resolution together with `compose_update`. Use the returned draft to verify the plan, references, `awaiting: assistant`, `nextStage: reviewAndGenerate` and `revisionPending: false`. Repair failures on this draft.
4. Check intent. A new mode selection for a composition, a concrete edit or an explicit render request authorizes one paid image by default. Keep that intent through subsequent choices. Uploads, settings and advice alone authorize none. Honor stop, hold and prepare-only instructions. For a held plan, wait for explicit release.
5. With intent, [submit and deliver](references/generation-rules.md) immediately. Never add a confirmation step.
