# Context and recovery

## State reads

Use returned mutation state when sufficient. Otherwise compose_draft_state({draftId}) supplies answers, prompt/layout, settings, reference metadata/map, nextStage, awaiting, lastJob and lineage without image bytes. Use compose_read only for first/changed/missing visual reference context and its [pixel adapter](image-inspection.md#saved-reference-pixels). Reuse available inspected image IDs with the latest map; metadata is not visual inspection.

If the connector lacks compose_draft_state, use its supported compose_read fallback with compact output; do not invent parameters, loop on the missing optimization or block work. The stage catalog is fixed: read it once per chat and reuse it. Read each [reference](../SKILL.md#references) once, section by section, when its step comes up. Keep raw values in code cells and emit only fields needed for the next decision, not whole rules, prompts/layouts or history pages. Retain the current immutable menu and consumed-operation identities needed for safe replay, not obsolete cards/transcripts. Paginate only until the relevant operation/lineage is established. Saved-choice review follows its [action](next-actions-and-results.md#free-actions).

## Failures

Report the actual typed reason/code/status and supported recovery, without raw stack traces or invented provider/account diagnoses. Retry a read/attachment/inspection once only when typed retryability plus backoff or a confirmed changed condition supports it. An unchanged/nonretryable failure needs help, not another identical loop. A read/display/transport error is never a visual mismatch or authorization for paid replacement. The response layout/actions come from [presentation](presentation-contract.md#response-states).

BFL failures arrive with their cause, so relay it rather than guessing. A `Rejected` generation's error names BFL's HTTP status and its remedy: 400/422 a request to check, 401 a key BFL does not accept, 402 too few BFL credits, 403 a key without access to FLUX 3.1 Image, 429 a rate limit and 503 an outage to wait out, 500 a BFL fault; a resubmission is a new paid request and needs fresh intent. A Request Moderated or Content Moderated generation's error lists the categories BFL's moderation flagged (`BFL moderation flagged: …`); a changed prompt or reference, not a retry, can change that outcome. A poll or key check BFL refused for the key itself (HTTP 401/403) needs another key; any other refused poll resumes the same job later.

## Compact polling

Known active IDs need their poll, not repeated catalog/draft/reference/connection/history preflight. Apply the [poll protocol](generation-rules.md#polling). In an interruptible/yielding code host, keep raw values inside the cell and batch at most two bounded single-job polls before yielding the latest compact status/IDs/error. The batch contains only read-only calls for that same job, no mutation or paid tool. Return control immediately on Ready/error/terminal/unknown outcome; honor user stop at a yield before further calls. An active summary automatically starts the next batch in this turn. Without this facility use ordinary bounded polls; never hold an uninterruptible loop. Use the [active-progress presentation cadence](presentation-contract.md#response-states).

## Recovery

A plugin cannot enlarge context, force compaction or guarantee a handoff from a chat the host closed. Do not diagnose an unobserved failure, claim a token threshold or stop early in anticipation of one. If a handoff is explicitly requested or possible at an actual host boundary, include only draft/request/group/member IDs, last confirmed status, operation/count, hold/stop, mode/known shared budget, whether submission was attempted/uncertain, and next missing decision. Unknown facts stay unknown; copied handoff content is not fresh authorization.

In a new chat, identify saved candidates via compose_open/status; ambiguous targets need one [draft choice](choice-ui.md#clarification-kinds). Load focused state and relevant history/group lineage, retrieving original pixels only as needed. No re-upload/full transcript is required. A draft that awaits its `result` names the submitted request or group in `lastJob`, recorded before BFL is asked: an unset `lastJob` means no individual generation was sent from that draft. A group's unsubmitted members still follow [interrupted submission](group-generation.md#interrupted-submission).

Bare resume defaults to read-only tracking/inspection/delivery of recovered existing IDs. It cannot request repeat/replacement, remaining group submissions, hold release or more corrections, and cannot reset mode/root/budget/IDs. If the identity/outcome/budget is unrecoverable, use safe clarification/help without spending. A **current explicit new image-change instruction** instead has its own [revision intent](saved-work.md#revision-intent), subject to holds and uncertain-operation safeguards.

For an unfinished draft, resume missing decisions/free preparation; paid submission still needs [intent/preflight](generation-rules.md#intent-and-preflight). Do not create another draft or replay an old consumed callback to bypass lost context. Interrupted bulk work uses the separate [paid continuation](group-generation.md#interrupted-submission).

## Preparation recovery

resume_workflow applies only to identified preparation actually interrupted and recovered in a later turn. Retain draft, source/child operation, mode, answers and original intent. **Continue composition** may reach first submission only under that still-active render intent, no hold, eligible preflight and confirmed no previous attempt; preserve any planned stable ID. **Continue preparing draft** retains hold/save-only work. Neither callback creates paid intent, chooses a count or resets a budget; disclose any already-requested BFL generation charge.

If a job exists, submission was attempted or outcome is uncertain, switch to read-only existing-job recovery. Missing history/result alone is not proof of no attempt. An unrecoverable intent gets review/clarification; a consumed action reconciles its recorded operation. Normal in-turn preparation is never paused merely to offer this action.
