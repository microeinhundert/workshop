# Generation groups and repeats

Use common [intent/preflight](generation-rules.md#intent-and-preflight), [mode execution](generation-rules.md#mode-execution), [verification](generation-rules.md#verification) and [recovery](context-and-recovery.md#recovery). This file owns counted submission/repeat identity and group management.

Every image uses the existing Studio/BFL connection and may incur one BFL image charge; never use another provider. In Walk through and verify a counted group shares at most **five additional paid correction attempts across the whole group** and all correction descendants, not five per member. Each correction child submits one image through compose_generate, never compose_generate_group or group addition.

## Count

Explicit numeric requests retain that number in confirmed `groupCount.count`. Several images without a number require the catalog's selectable `groupCount`: numeric presets such as 2/4/6/8/10 and optional Custom with a labeled numeric blank fallback, no Choose for me. Whole numbers 1–50 only, never clamp/choose/increase count. Above 50 ask for a supported count or user-specified separate-request split. Settings-only count changes do not submit. Absent a multiple-image request use one image; revisions default to one regardless of old saved count.

A group snapshots one complete prompt, original references/layout/resolution at start; later draft edits do not alter members. Runs vary naturally without diversity guarantee. Never invent per-member prompts/poses/outfits; distinct creative directions need ordinary staged resolution.

## Submit

Choose one stable group request ID for the current authorized operation, then `compose_generate_group({draftId,requestId,count})`. Each call submits at most three; while `submissionRemaining` is true, automatically call again with identical IDs and TOTAL count, recording returned members before the next batch. Never submit its members through single-generation tools. Same-ID calls are idempotent; missing response uses `compose_group_status` to recover members/progress before any continuation. New explicitly requested sets use new group IDs; uncertainty, failure and duplicate callbacks never do. Failed/Unknown members occupy their slots and are not automatic replacements; replacement needs new explicit intent.

### Interrupted submission

Keep `resume_waiting` read-only. `continue_group` is eligible only with recoverable original operation, draft/group IDs, explicitly requested total count, submitted ORIGINAL member IDs and genuinely unsubmitted remainder. Bind those facts, hold state and permitted charge to the [immutable menu](choice-ui.md#immutable-menus). Never derive remaining from all members/group.count alone: repeats/additions may belong to other requests; Failed/Unknown/Rejected/Deleted originals already occupy slots. Uncertain membership/outcome means read-only recovery/help.

Label **Continue {remaining} remaining images — paid**. Adjacent sentence: **This continues your original {count}-image request and may incur up to {remaining} additional BFL image charges.** A hold/stop remains binding; this does not release a separate hold. On selection re-read `compose_group_status`: changed original count/membership/remaining retires the menu without spending; completed work is delivered. Otherwise resume the same draftId/requestId/TOTAL count through the submit protocol. Consumed duplicate selection only reconciles recorded work, never restarts/enlarges it. Another actual interruption may show a fresh eligible menu with current remainder. No repeat/addition/replacement IDs or budget reset. The assistant must remain in an active turn to submit batches; no background-submission promise.

## Poll

Start `compose_poll_group({draftId,requestId,pollCursor:0})`; carry `nextPollCursor`, continue while `polling.continuePolling` using returned short retry interval. Each call checks at most three generating members. Follow common [polling exits](generation-rules.md#polling) and [read-failure policy](context-and-recovery.md#failures), retaining IDs/cursor and other members through errors. Viewing/status/polling never submits. Resolve and [inspect](image-inspection.md#result-inspection) every Ready member by its own IDs; [display pagination](result-page-handoff.md#groups) does not limit inspection. Terminal headings/counts/actions are in the [response states](presentation-contract.md#response-states).

## Repeat

Before a repeat, verify BFL connectivity, completed source ownership/Ready status and its stored input snapshot; do not require mutable source-draft questionnaire/settings to match that snapshot. An unchanged explicit rerun of one finished image uses `compose_repeat({draftId,requestId,repeatRequestId})` once from that image's saved snapshot, not current draft edits. Keep source IDs distinct from one stable ID for THIS repeat operation. Finished source/same prompt is not evidence that the repeat already exists; recover history only when it identifies this operation. Unrecoverable operation identity requires clarification, not another paid ID. Same repeat ID returns the same image without another charge; uncertain response reconciles it. Poll the repeat as a single job with `requestId:repeatRequestId`; deliver that result. Changed images use [revision execution](saved-work.md#revision-execution), not repeat.

A repeat joins the source group; a standalone source and repeat form a group of two. This membership does not enlarge an earlier bulk request's original count.

## Manage

Library entries use `kind:"group"`, count/progress and one group link. `compose_group_status` gives members with `origin` (`bulk`/`repeat`) and `repeatOf`; edit/repeat receives the selected MEMBER request ID. Ambiguity uses one image-number clarification. The group page's addition control has its own paid-count confirmation, not authority for chat to add images.

Explicit `compose_delete_generation` removes one member, retaining group; `compose_delete_group` removes group/all members including repeats and prevents future joins. Preserve drafts/references; no provider cancellation/refund or automatic replacement. Common deletion success/uncertainty rules are in [saved-work](saved-work.md#browse-and-delete).
