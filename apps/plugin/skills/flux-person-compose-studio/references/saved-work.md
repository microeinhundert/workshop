# Saved generations and follow-up edits

Read only the section needed by the current decision-graph node.

- Browse and delete saved generations
- Follow-up edits

## Browse and delete saved generations

For an explicit request to view, manage or delete existing generations, use this management flow instead of restarting scene/person collection. The private Studio library URL is returned as `libraryUrl` by `compose_status` / `compose_open`; show an **Open library** link to that exact URL. The library shows every saved image newest first in a grid sectioned by day, with a favorites filter and pagination; an image opens in a full-screen viewer that swipes to its neighbours and shows its details, download, repeat and a confirmation dialog for deleting it. A groups page beside it shows one folder per generation group.

Use `compose_generations({cursor?})` to inspect saved generations across all drafts. Follow `nextCursor` to inspect further pages when needed; a single page is not the user's entire history, and pages are not a guaranteed global date ordering. Summarize only relevant IDs, dates, statuses and captions rather than printing all data.

Only when the user requests deletion of an identified generation, call `compose_delete_generation({draftId,requestId})` with the exact selected IDs. Do not delete merely because a user asks to view a result or a caption mentions deletion. If the target is ambiguous, present a single selectable clarification using the shared choice UI. Never delete extra generations or entire drafts to satisfy an individual deletion request.

Deletion removes that result's saved image and library/history entry while preserving drafts, uploaded references and existing follow-up drafts. It keeps a minimal deletion marker to reserve the old paid request ID; never reuse it for a fresh generation. Deleting a pending job does not cancel it at BFL or refund a charge. The deletion operation is safe to retry with the same IDs after a storage failure. Only report success after the backend returns `deleted:true`; otherwise preserve context and report the actual error.

Listing, viewing and deleting saved generations do not call BFL and need no new paid-generation authorization. Keep the provider-lock, generation-intent and idempotency rules for any subsequent new generation.

## Follow-up edits

For "change the coat", "hair to knees", "edit the first version" or "different pose", revise the prompt and generate a fresh image from the original uploads. Do not repeat uploads or the original questionnaire. Use `compose_history` to select the completed version's `requestId` (default to the most recent unambiguous version), then `compose_edit({draftId,requestId,instruction})` to create a child draft; for a Walk through and verify version add `purpose:"user_edit"` only when this is an actual user-requested change (automatic verification uses `purpose:"correction"`), which starts a new requested output with its own correction budget. This tool copies the selected version's saved prompt, confirmed answers and layout while retaining the original uploaded scene/person and the selected version's optional-reference snapshots; it never copies the generated output image.

Read that child with `compose_read`. Treat `revisionInstruction` as the requested change, and rewrite `prompt` into a complete, consistent description of the entire desired composition. Preserve previously confirmed details except those the user changes; remove conflicting old wording. Save the full caption, any re-confirmed answers and full composition boxes with `compose_update`. The backend blocks generation while `revisionPending` is true; saving the complete revised prompt clears it. For a visual revision, integrate the requested change into the complete caption; never save only a short delta. For a resolution-only revision, save the existing complete caption unchanged together with the new resolution. Keep or remeasure boxes on the original scene, including the person replacement/insertion and any affected hair or clothing geometry. A hair-only change still needs the complete person composition because the generated result is not an input.

For historical versions made with generated bases, the backend follows saved ancestry to recover the original scene and clears old-base boxes. Recover earlier confirmed composition details from parent history when the selected caption contains only a delta; rebuild the complete caption/layout against the original uploads. If the original ancestry is unavailable or deleted, report the returned error and request the missing original reference context through the usual staged flow; never fall back to editing the generated image. Old unsubmitted drafts with generated bases must be replaced by a fresh `compose_edit` child.

Present selectable options only for genuinely missing decisions. If the user already specifies the change, do not ask redundant questions. Verify the saved full prompt, references and boxes, then submit the requested fresh generation or explicitly counted group automatically using the child draft ID and a stable request ID. Do not request approval or a Generate click. The user's image-change request is sufficient intent; honor an explicit draft-only or hold instruction. Preparing or revising a draft alone does not call BFL; only `compose_generate`, `compose_generate_group` or `compose_repeat` submits paid jobs. Reuse an existing matching request rather than making another charge. Preserve every existing version and use the normal result-link delivery.

A single explicit revision of a Surprise me or Walk through output remains a single generation in that mode. A request for an automatic bounded retry loop is not the same operation; use [generation-rules.md](generation-rules.md)'s outside-verification limitation path before any submission. Do not expand a one-version edit into automatic paid corrections.
