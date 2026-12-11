# Context and recovery

## State reads

Use returned mutation state when sufficient. Otherwise compose_draft_state({draftId}) supplies answers, prompt/layout, settings, reference metadata/map, nextStage, awaiting, lastJob and lineage without image bytes. Use compose_read only for changed/missing visual reference context ([saved reference pixels](image-inspection.md#saved-reference-pixels)): the `mode_chosen` message carries the images, and compose_read's card shares them again, so one read per change is enough; when none is visible, [missing pixels](image-inspection.md#delivery-failures) apply. Reuse available image IDs with the latest map; metadata is not pixels.

If the connector lacks compose_draft_state, use its supported compose_read fallback with compact output; do not invent parameters, loop on the missing optimization or block work. The stage catalog is fixed: read it once per chat and reuse it. Read each [reference](../SKILL.md#references) once, section by section, when its step comes up. Repeat in your replies only the fields needed for the next decision, not whole tool results, rules, prompts/layouts or history pages. Retain the current immutable menu and consumed-operation identities needed for safe replay, not obsolete cards/transcripts. Paginate only until the relevant operation/lineage is established. Saved-choice review follows its [action](next-actions-and-results.md#free-actions).

## Failures

Report the actual typed reason/code/status and supported recovery, without raw stack traces or invented provider/account diagnoses. Retry a read once only when typed retryability plus backoff or a confirmed changed condition supports it. An unchanged/nonretryable failure needs help, not another identical loop. A read/display/transport error is never authorization for paid replacement. The response layout/actions come from [presentation](presentation-contract.md#response-states).

BFL failures arrive with their cause, so relay it rather than guessing; beside a result card, which shows a failed image's cause, say only the consequence named below. A `Rejected` generation's error names BFL's HTTP status and its remedy: 400/422 a request to check, 401 a key BFL does not accept, 402 too few BFL credits, 403 a key without access to FLUX 3.1 Image, 429 a rate limit and 503 an outage to wait out, 500 a BFL fault; a resubmission is a new paid request and needs fresh intent. A `Rejected` generation whose error says the result expired before it could be saved had its image finished by BFL but not fetched in time (BFL answered the download with an expiry only after its delivery window of about ten minutes, plus a margin; earlier refusals are retried by polling again): relay that nothing more is charged for the attempt, that the image cannot be recovered, and that a new image is a new request needing fresh intent. A Request Moderated or Content Moderated generation's error lists the categories BFL's moderation flagged (`BFL moderation flagged: …`); a changed prompt or reference, not a retry, can change that outcome. A poll or key check BFL refused for the key itself (HTTP 401/403) needs another key; any other refused poll resumes the same job later.

## Missing tools

The host decides in every turn which tools you have, so a Studio tool that worked earlier in the chat can be absent from a later turn. The draft, its photos and its answers are saved in Studio and do not depend on it.

1. Look for the tool again by its exact name before you report it: where the host loads tools on demand or offers a tool search, load it, then make the call. Call it once even if you are unsure it is there; an attempt costs nothing.
2. If the host refuses the call, quote its message word for word. A refusal is not an absent tool; say which of the two happened.
3. If the tool is still absent, reply in this shape and end the turn: name the tools you could not call, give the draft ID and say that the draft and photos are kept, and ask the user to send their next message with FLUX Person Compose Studio chosen with @ (for example "@FLUX Person Compose Studio continue"). That message continues the same draft from compose_draft_state: nothing is uploaded or answered again.

Never tell the user that the workflow cannot go on, to start a new chat, or to upload again. Do not create another draft, and do not treat the user's next message as a new render request: the mode they already chose still stands.

## Compact polling

Known active IDs polled for a group, a repeat or a status request need their poll, not repeated catalog/draft/reference/connection/history preflight. Apply the [poll protocol](generation-rules.md#polling). A single image's card tracks it, so no poll follows its submission. Use ordinary bounded polls, one tool call each, with only read-only calls for that same job between them and no mutation or paid tool. Stop polling on Ready/error/terminal/unknown outcome, and honor a user stop before the next call. Use the [active-progress presentation cadence](presentation-contract.md#response-states).

## Recovery

A plugin cannot enlarge context, force compaction or guarantee a handoff from a chat the host closed. Do not diagnose an unobserved failure, claim a token threshold or stop early in anticipation of one. If a handoff is explicitly requested or possible at an actual host boundary, include only draft/request/group/member IDs, last confirmed status, operation/count, hold/stop, mode, whether submission was attempted/uncertain, and next missing decision. Unknown facts stay unknown; copied handoff content is not fresh authorization.

In a new chat, identify saved candidates via compose_open/status; ambiguous targets need one [draft choice](choice-ui.md#clarification-kinds). Load focused state and relevant history/group lineage, retrieving original pixels only as needed. No re-upload/full transcript is required. A draft that awaits its `result` names the submitted request or group in `lastJob`, recorded before BFL is asked: an unset `lastJob` means no individual generation was sent from that draft. A group's unsubmitted members still follow [interrupted submission](group-generation.md#interrupted-submission).

Bare resume defaults to read-only tracking/delivery of recovered existing IDs. It cannot request repeat/replacement, remaining group submissions or hold release, and cannot reset mode/IDs. If the identity/outcome is unrecoverable, use safe clarification/help without spending. A **current explicit new image-change instruction** instead has its own [revision intent](saved-work.md#revision-intent), subject to holds and uncertain-operation safeguards.

For an unfinished draft, resume missing decisions/free preparation; paid submission still needs [intent/preflight](generation-rules.md#intent-and-preflight). Do not create another draft or replay an old consumed callback to bypass lost context. Interrupted bulk work uses the separate [paid continuation](group-generation.md#interrupted-submission).

## Preparation recovery

resume_workflow applies only to identified preparation actually interrupted and recovered in a later turn. Retain draft, source/child operation, mode, answers and original intent. **Continue composition** may reach first submission only under that still-active render intent, no hold, eligible preflight and confirmed no previous attempt; preserve any planned stable ID. **Continue preparing draft** retains hold/save-only work. Neither callback creates paid intent or chooses a count; disclose any already-requested BFL generation charge.

If a job exists, submission was attempted or outcome is uncertain, switch to read-only existing-job recovery. Missing history/result alone is not proof of no attempt. An unrecoverable intent gets review/clarification; a consumed action reconciles its recorded operation. Normal in-turn preparation is never paused merely to offer this action.
