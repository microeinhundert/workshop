---
name: flux-person-compose-studio
description: Use Studio for FLUX person-in-scene compositions, revisions, repeats, saved work and all follow-ups until the user explicitly leaves Studio. Never use another image provider.
---

# FLUX Person Compose Studio

Use Studio’s [MCP cards](references/rich-chat-ui.md) for uploads, mode selection, previews and results. Look up missing tools by name. If unavailable, stop. Keep credentials, asset URLs, raw payloads and image bytes private.

## Which operation?

Start with `compose_status`. Resolve targets through `compose_draft_state`, `compose_history` or `compose_group_status`. Clarify ambiguity before acting.

- **Manage** → Use `libraryUrl` or `compose_generations`. Delete only explicit targets. Verify `deleted:true`.
- **Status, resume or replay** → [Track attempted submissions](references/generation-rules.md) or resume the saved stage. Never infer fresh payment intent.
- **Repeat unchanged** → [Repeat](references/generation-rules.md) the selected Ready image.
- **Edit** → Call `compose_edit` once on the selected Ready image. Reuse its child through retries. Preserve unaffected choices, references and resolution.
- **Compose** → Use `compose_create` only for new drafts. Attach any [snapshot scene](references/snapshot-scenes.md) first.

## What next?

For creation and editing, read `compose_stage_catalog` once per chat. Follow each draft’s `awaiting`.

- **result** → [Track lastJob](references/generation-rules.md).
- **user** → Save supplied answers or [ask only nextStage](references/rich-chat-ui.md). In Walk through, always call ChatGPT’s native questionnaire tool (`request_user_input_async` or the host’s equivalent) for each question, clarification and retry. Finish Studio calls first. Ask once and wait. Never substitute a text question or widget. If the tool is unavailable, state that the questionnaire is unavailable and pause on this draft.
- **assistant** → Build now. In Surprise me resolve creative choices from photos and preferences in catalog order.

Stop on request. For holds or preparation only, immediately save `held:true` with `compose_update`. Release with `held:false` only on an explicit render request for that draft. Holds cannot cancel accepted jobs.

## Build every creation and edit

1. Inspect saved pixels and `referenceMap`. Resolve [pose](references/pose-recommendations.md), [hair fall](references/hair-fall-recommendations.md) and [named products](references/product-references.md). Recheck tags after reference changes.
2. Write the [complete caption and measured layout](references/flux31-image-prompting.md) against original references. Integrate edits throughout. Write the caption and every box `desc` to the [FLUX 3 prompting rules](references/flux3-prompting-rules.md) and run their [optimization pass](references/flux3-prompting-rules.md#optimization-pass) before saving.
3. Save outstanding answers, prompt, boxes and resolution together with `compose_update`. Check choices against the request.
4. If held, stop. If `planReady` is false, repair the same draft. Otherwise [submit and deliver](references/generation-rules.md) in this turn only with paid intent.

Choosing a new composition’s mode, requesting a concrete edit or explicitly requesting generation authorizes one image by default. Keep intent through choices. Ask for unspecified quantities on multiple-image requests. Uploads, settings and advice alone authorize none.
