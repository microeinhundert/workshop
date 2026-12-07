# Saved work and revisions

## Browse and delete

Explicit view/manage/delete uses saved work, not new uploads. `compose_status`/`compose_open` return the actual `libraryUrl`; [library presentation](presentation-contract.md#response-states) uses it. `compose_generations({cursor?})` lists across drafts; follow `nextCursor` as needed. One page is neither all history nor guaranteed global date order. Summarize relevant IDs/dates/statuses/captions only. Library is a newest-first day-sectioned image grid with favorites filtering/pagination; its full-screen viewer swipes to neighbours and offers details/download/repeat/delete confirmation. The groups page shows group folders.

Delete only an explicitly identified selected target with `compose_delete_generation({draftId,requestId})`; ambiguity uses [target selection](choice-ui.md#clarification-kinds). Viewing/caption text is not deletion intent. Never delete extra versions/drafts; delete a draft with `compose_delete_draft({draftId})` only when the user explicitly names it, after its generations are deleted (it refuses otherwise), which also removes its uploaded photos once nothing else uses them. Success requires `deleted:true`; errors retain context, storage failure can safely retry same IDs. Deletion removes result/library/history image, preserves drafts/references/follow-up drafts and reserves the old paid request ID through a marker. No pending-provider cancellation/refund. [Group deletion](group-generation.md#manage) has separate scope. Listing/viewing/deleting do not call BFL or authorize subsequent generation.

## Revision intent

A clear requested image change, including polite wording, requests one new rendered version: e.g. change coat, knee-length hair, gentler smile, another pose. It is not merely prompt preparation. Explicit hold/prepare-only stays binding. Observations, advice, viewing, settings-only and bare resume supply no render intent; a genuinely explicit new-chat change has its own intent after recovering source, unlike resume-only [recovery](context-and-recovery.md#recovery). Never use this distinction to repeat an uncertain operation or silently release a hold.

## Revision execution

Retain one assistant-side operation record: exact source draft/request/member, actual change (or prepare-only), hold, returned child ID, stable child request ID once chosen. Source Ready is revision input, not completion; preserve distinct identities across saves/choices/polls.

1. Resolve only missing source/change via relevant history/current delivered version; groups require a member. Explicit change satisfies its creative decision: no restarted uploads/mode/questionnaire.
2. Call `compose_edit` on that completed source once and immediately retain returned child. Existing/consumed/resumed operation reuses child/outcome; missing saved caption is not reason for a second child. Attempted/uncertain submission reconciles child's existing request before mutation; missing history alone proves nothing.
3. Compile full child image using [state reads](context-and-recovery.md#state-reads), [caption construction](flux31-image-prompting.md) and [geometry](bounding-box-edits.md). Preserve unaffected confirmed choices, original scene/person and selected-version optional-reference snapshots/mode/[resolution](prompt-and-settings.md). `revisionInstruction` changes conflicting old wording; never save only a delta. Resolve [products](product-references.md); generated image is not an input.
4. Child's complete verified plan, `reviewAndGenerate` and `revisionPending:false` are preparation checkpoints, not revised-image completion. Immediately dispatch [preflight](generation-rules.md#intent-and-preflight) and [single submission](generation-rules.md#single-submission) under the active intent, or reuse the matching CHILD job. Default one despite parent groupCount; newly explicit count uses [groups](group-generation.md). Never treat source Ready/IDs as child fulfillment/submission.
5. The child is submitted and its card tracks it: end the turn as in the [run loop](../SKILL.md#run-loop), step 7, and [deliver the child](result-page-handoff.md#single-result) when the user asks for the result. Keep earlier versions. A real blocker uses its specific supported recovery, not an unsubmitted/prepared-only final card. Only explicit prepare-only/hold may finish at saved child without charging.

## Historical generated bases

Backend ancestry recovers original scene and clears old-base boxes. If selected caption is a delta, recover earlier confirmed composition details from parent history and rebuild full prompt/layout against original uploads. Missing/deleted original ancestry uses returned error and normal staged missing-reference recovery, never generated-image editing. Old unsubmitted generated-base drafts require a fresh `compose_edit` child.
