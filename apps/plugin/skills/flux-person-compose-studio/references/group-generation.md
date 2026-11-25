# Generation groups and repeats

Every image uses the existing Studio/BFL connection and may incur one BFL image charge. Never use another provider.

## Exact user-supplied count

“Generate 6 variations” requests six images. A request for several images without a number leaves quantity missing: use the one-question selectable `groupCount` stage of the stage catalog. Never choose or increase the paid count yourself. Persist an explicit count as the confirmed `groupCount` answer, whose `count` holds the number. Support 1–50 images per request; never silently clamp. For larger requests, explain the limit and ask for a supported count or a user-specified split into separate requests. A settings-only count change does not request paid submission.

A group keeps one prompt, original references, layout and resolution, saved when it starts. Independent runs can vary naturally; no degree of diversity is guaranteed. Do not invent per-image poses/outfits or different prompts. Settle distinct creative directions through the ordinary staged workflow.

Without a request for several images, use one ordinary generation. Follow-up changes default to one new version; an old `groupCount` answer is not authority for another counted set unless the user explicitly asks for it. Honor hold, draft-only and stop-submitting instructions.

## Submit and resume

1. Verify saved scene/person and optional references, confirmed choices, complete prompt/layout, resolution and BFL connection.
2. Choose one stable group `requestId`. Call `compose_generate_group({draftId,requestId,count})` without a final approval or Generate button.
3. Each call starts at most three images. While `submissionRemaining` is true, automatically call it again with the SAME IDs and count; it submits only the images not yet started. Do not call single-generation tools for its images.
4. Lost/interrupted responses recover the same group with the same IDs; the same request ID never pays twice. Use `compose_group_status` to recover its member IDs and progress without provider calls.
5. Later draft edits never affect the group's images. A new user-requested output set from the draft needs a new group ID. Never replace an ID to recover failure, uncertainty, a duplicate final choice or an old callback.

After interruption, keep Resume waiting read-only. When the original operation/count and genuinely unsubmitted remainder can be established, offer the explicit paid continue_group action from next-actions-and-results.md; it resumes the original IDs and total count, not a new group or replacement run. Unknown outcomes or unrecoverable request membership/count use read-only recovery/help, without guessed arithmetic or paid work.

Failed or Unknown submissions keep their place and are never retried automatically. Report actual failures while preserving successful images. Only a new explicit request can authorize replacement runs.

## Repeat

A finished source image is not an existing repeat operation. Keep its source IDs separate from the stable repeatRequestId for the current explicit request; reuse history only when it identifies that repeat operation, never merely the same source/prompt. On resume, recover the existing repeatRequestId; if the operation cannot be identified, stop and clarify rather than inventing another paid ID.

When the user asks for another run of one specific finished image, unchanged, call `compose_repeat({draftId,requestId,repeatRequestId})` once with the image's IDs and one new stable `repeatRequestId`. It submits one paid image from that image's saved input, never from later draft edits. The repeat joins the image's group; a standalone image and its repeat form a new group of two. Calling again with the SAME repeatRequestId returns the same repeat without paying again; never mint another ID to recover an uncertain response. Poll the repeat with `compose_poll({draftId,requestId:repeatRequestId})` like a single job and deliver its result link. A requested change to the image is a fresh version through `compose_edit`, not a repeat.

## Poll and deliver

After submission, call `compose_poll_group({draftId,requestId,pollCursor:0})`. Carry its `nextPollCursor` into subsequent calls, and continue while `polling.continuePolling` is true using the short returned retry interval. Each call checks at most three generating members. An active group or end of one polling batch is not a turn exit: keep the same IDs/cursor and poll again, without Continue waiting/Resume waiting/Check status. Only real interruption/user stop/observed blocking failure permits recovery UI; a resume request re-enters the loop immediately. Poll errors do not discard other members; retry status checks with the same IDs, never replace an uncertain submission.

Polling and browser viewing never submit images. Continue submission only through the original group request, within the requested count and while the user still wants it. The assistant must stay in an active chat turn to submit the rest of a request; do not promise background submission after chat interruption.

Inspect every Ready member through `compose_inspect_image` using its own draft/request IDs from `compose_group_status`. Inspection does not submit or authorize a replacement. Report inspection failures accurately and retain successful members.

At the terminal state or when attention is required, use the exact group-status heading mapping in [presentation-contract.md](presentation-contract.md), report actual ready/failed/uncertain counts and deliver one **View generation group** link only when a top-level `viewUrl` is returned. A group with no Ready images is not ready or partially ready. Unknown submissions remain uncertain, not confirmed failures, and never authorize replacement jobs. Its single detail page shows previews in the order the images joined, progress, the shared prompt and individual full-resolution original downloads. For ordinary uncorrected groups do not list an individual detail-page link per member; for verification children follow the corrected-group exception in [presentation-contract.md](presentation-contract.md). Render authorized native Ready-member previews using next-actions-and-results.md's result cards; never print bytes/base64 or expose provider signed URLs. Do not call `compose_result` or single-job `compose_poll` using a group ID.

## Manage

Library/history entries have `kind:"group"`, count, progress and one group link. Use `compose_group_status` to identify a member for a requested edit or repeat; each member lists its `origin` (`bulk` or `repeat`) and, for a repeat, `repeatOf`. Pass that member request ID to `compose_edit` or `compose_repeat`. If ambiguous, ask one selectable image-number question. Additional requested sets from the draft receive new group IDs while earlier groups remain saved. The group page also lets the user add more images after a confirmation that states how many paid images it submits.

For explicit deletions, `compose_delete_generation` removes one member and keeps the group; `compose_delete_group` removes the group and all members, repeats included, and nothing can join it afterwards. Both preserve drafts/references. Deletion does not cancel or refund running BFL jobs. Never automatically replace deleted images.

## Generation-mode verification

Surprise me resolves creative answers but never chooses a billable group count. Walk-through modes ask the existing creative stages. Walk through and verify shares at most five additional paid correction attempts across the whole user-requested group, not five per member. Inspect each Ready member and correct only identified visual failures through `compose_edit` child drafts with `purpose:"correction"`, which the backend counts against the group's shared budget, preserving the originals and group page. Deliver the corrected-version mapping and best-version links required by [presentation-contract.md](presentation-contract.md); these child links are explicitly exempt from the ordinary single-group-link restriction. Stop when all inspected outputs fit the confirmed brief, the shared budget is exhausted, the user stops, or a tool/provider outcome prevents reliable verification. Mode selection and child branching never authorize resubmitting an uncertain request under a new ID.

Automatic correction children always use compose_generate for one image, never compose_generate_group or group addition. Their saved correction.root retains the original group's shared budget across members and descendants. A budget rejection ends correction spending for that root; preserve successful original and corrected images, and use the corrected-group delivery mapping. Never bypass the limit with a fresh group or a user_edit label absent an actual user-requested change.
