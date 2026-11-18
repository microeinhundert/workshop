# Bulk generation groups

Every member uses the existing Studio/BFL connection and may incur one BFL image charge. Never use another provider.

## Exact user-supplied count

“Generate 6 variations” requests six images. “Bulk” without a number leaves quantity missing: use the one-question selectable `bulk_count` stage. Never choose or increase the paid count yourself. Persist an explicit count in the merged `choices.workflow.bulk_count`. Support 1–50 items per group; never silently clamp. For larger requests, explain the limit and ask for a supported count or user-specified split into separate groups. A settings-only count change does not request paid submission.

Each group uses one frozen prompt, original references, layout and resolution. Independent runs can vary naturally; no degree of diversity is guaranteed. Do not invent per-item poses/outfits or different prompts. Settle distinct creative directions through the ordinary staged workflow.

Without a bulk request, use one ordinary generation. Follow-up changes default to one new version; an old bulk_count is not authority for another counted set unless the user explicitly asks for it. Honor hold, draft-only and stop-submitting instructions.

## Submit and resume

1. Verify saved scene/person and optional references, confirmed choices, complete prompt/layout, resolution and BFL connection.
2. Choose one stable group `request_id`. Call `compose_generate_bulk({draft_id,request_id,count})` without a final approval or Generate button.
3. The first call reserves exact ordered membership and a frozen draft snapshot. Each call starts at most three unclaimed slots. While `submission_remaining` is true, automatically repeat the operation with the SAME IDs and count. Do not call single-generation tools for members.
4. Lost/interrupted responses resume the same group. Use `compose_bulk_status` to recover its member IDs and progress without provider calls. Completed slots are not generated again.
5. A reserved group count cannot change, and later draft edits cannot affect remaining slots. A new user-requested output set needs a new group ID. Never replace an ID to recover failure, uncertainty, a duplicate final choice or an old callback.

Failed or Unknown submissions retain their slot and are never retried automatically. Report actual failures while preserving successful images. Only a new explicit request can authorize replacement runs.

## Poll and deliver

After submission, call `compose_poll_bulk({draft_id,request_id,poll_cursor:0})`. Carry its `next_poll_cursor` into subsequent calls, and continue while `polling.continue_polling` is true using the short returned retry interval. Each call checks at most three already-submitted members. Poll errors do not discard other members; retry status checks with the same IDs, never replace an uncertain submission.

Polling and browser viewing do not start queued slots. Continue submission only through the original bulk operation, within the requested count and while the user still wants it. The assistant must stay in an active chat turn to submit queued work; do not promise background submission after chat interruption.

At the terminal state, report ready/failed/uncertain counts and deliver one **View generation group** link to the top-level `view_url`. Its single detail page shows ordered previews, progress, the shared prompt and individual full-resolution original downloads. Do not list an individual detail-page link per member, embed image bytes in chat or expose provider signed URLs. Do not call `compose_result` or single-job `compose_poll` using a group ID.

## Manage

Library/history entries have `kind:"bulk"`, count, progress and one group link. Use `compose_bulk_status` to identify a member for a requested edit; pass that member request ID to `compose_edit`. If ambiguous, ask one selectable image-number question. Additional requested sets receive new group IDs while earlier groups remain saved.

For explicit deletions, `compose_delete_generation` removes one member and retains the group; `compose_delete_bulk` removes the group and all members, including queued slots. Both preserve drafts/references. Deletion does not cancel or refund running BFL jobs. Never automatically fill deleted slots. Deleted IDs cannot submit new work on retry.

