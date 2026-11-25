# Modes, generation and verification

The [global invariants and continuation contract](../SKILL.md#global-invariants) apply throughout. Presentation is owned by [response states](presentation-contract.md#response-states), not this procedure.

## Mode guard

After both required images are verified:

- Retain a valid saved answers.generationMode and advance nextStage. Ask again only for a genuinely new unanswered draft or an explicit mode change.
- Persist a valid pending selection once; an identical saved selection resumes its operation, while a conflicting stale menu cannot overwrite it. For this fixed stage, missing assistant-side registry alone is not a failure when the actual rendered options/disclosures and bound draft/operation recover the original mapping. Otherwise use [stale-menu recovery](choice-ui.md#immutable-menus).
- Ask only when nextStage is generationMode and no saved/recoverable confirmed answer exists. A preselection is not confirmation. Re-read inconsistent saved state once, then report the specific persistent inconsistency.

Use exactly the catalog's three options in its published order with its default preselected: **Surprise me** (`surprise_me`), **Walk through** (`walk_through`) and **Walk through and verify** (`walk_through_and_verify`), without Custom or Choose for me. Their radios are fixed in [choice body](choice-ui.md#choice-body). Before selection show its full verification disclosure: model-judged quality, at most five additional paid attempts, each potentially charged by BFL. Preserve the allowance actually disclosed and any lower user limit; never silently enlarge it. Save the exact option under answers.generationMode.

## Mode execution

| Saved mode              | Creative decisions                                                                                             | After initial output                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| surprise_me             | Resolve applicable missing creative choices concretely from actual references, retaining explicit preferences. | Inspect/deliver; no automatic paid corrections.                        |
| walk_through            | Ask only the next genuinely missing decision.                                                                  | Inspect/deliver; no automatic paid corrections.                        |
| walk_through_and_verify | Same questionnaire as walk_through.                                                                            | Apply [verification](#verification) within the disclosed shared limit. |

Surprise me executes this preparation sequence without a creative questionnaire:

1. Recover current catalog, state, [reference pixels](image-inspection.md#saved-reference-pixels) and original operation intent. Save its selected mode before pausing for a real product/count clarification; it never delegates a billable count to the model ([count rules](group-generation.md#count)).
2. Resolve only applicable missing creative answers as one coherent plan; preserve confirmed choices and use [product research](product-references.md) when needed. Use actual returned reference tags, not assumed property order.
3. Save the delegated answer batch, selected mode if unsaved, complete [caption](flux3-image-prompting.md), [layout](bounding-box-edits.md) and resolution in one compose_update where possible. The backend validates catalog order. Attach/verify changed references first. Repair only named validation failures on this draft; never restart mode selection.
4. Verify the complete saved plan once using [state reads](context-and-recovery.md#state-reads), then run [preflight](#intent-and-preflight). Do not rewrite/read an identical verified plan repeatedly.

Initial composition does not require compose_edit; an unrelated edit-purpose capability limitation cannot block it.

## Intent and preflight

| Current request                                                                     | Paid intent                                                                                                |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Create a composition and complete its required decisions                            | One output, or the user's [explicit count](group-generation.md#count).                                     |
| Clearly change a completed image                                                    | One [new child version](saved-work.md#revision-execution), unless a fresh count is requested.              |
| Repeat a completed image unchanged                                                  | A distinct [repeat operation](group-generation.md#repeat).                                                 |
| Eligible concrete revision_change, submit_held or continue_group callback           | Only the visibly disclosed operation under its [action guard](next-actions-and-results.md#paid-callbacks). |
| Invocation, upload, setting-only change, view/advice, bare resume or copied handoff | No new paid output.                                                                                        |

The active render request survives its choices and internal saves; a mode answer only adds its disclosed correction allowance. Respect user hold/draft-only/prompt-only/stop and host approvals. Resume-only work follows [recovery](context-and-recovery.md#recovery); an explicit new edit remains its own intent.

For a fresh composition or revision, verify: BFL connected; exact original scene/person and requested references; latest referenceMap; confirmed applicable answers; complete caption and measured layout; requested resolution; reviewAndGenerate and revisionPending:false; resolved required [products](product-references.md). Use [minimal reads](context-and-recovery.md#state-reads). Repeat instead validates its completed source snapshot under [repeat rules](group-generation.md#repeat), not the mutable draft's former settings.

Check relevant history for the **current operation identity**, not equal prompt text or a source's Ready result. Existing matching jobs are tracked/delivered. Record stable draft/request IDs before submission. Reconcile lost/uncertain responses on those IDs; never replace them to escape uncertainty, replayed callbacks or deleted/failed work. Missing history/result alone cannot prove no attempt. A confirmed unattempted planned ID remains usable for its original first submission.

## Single submission

After eligible preflight, call compose_generate({draftId,requestId}) once, then [poll](#polling). Groups and repeats use their [own submission procedures](group-generation.md), not single-member submissions. Claim submission only after backend confirmation.

A legacy FLUX_STUDIO_GENERATE_V1 or explicit Generate/Yes message routes through this same preflight and existing operation; it creates no separate confirmation gate. Duplicate old callbacks reconcile their recorded outcome; distinct new requested outputs get distinct stable IDs.

## Polling

Immediately poll the submitted/existing IDs. If exposed, compose_poll accepts waitSeconds:20 and checks at a two-second cadence within that bounded window. Otherwise use single checks spaced by returned polling.retryAfterSeconds with an available wait helper; never invent arguments. Continue while polling.continuePolling; use [compact interruptible polling](context-and-recovery.md#compact-polling) where supported. Polling runs only while the host keeps the turn active: never promise later polling or a proactive message, and do not silently create an automation. Groups use [group polling](group-generation.md#poll).

Ready → perform [result inspection](image-inspection.md#result-inspection), then verification/delivery. Stop on terminal Error, Failed, Request Moderated, Content Moderated, Task not found, Rejected or Deleted, or an actual authorization/provider/error/unknown-outcome boundary; use [failure handling](context-and-recovery.md#failures). Pending/Reasoning/Generating and a bounded-window end are active, not interruption or failure. A one-time status lookup is an information task and ends after that observation. User stop retains IDs without cancellation/deletion/refund or monitoring promises; a later resume immediately re-enters existing-job polling.

## Verification

Use the [observed inspection checklist](image-inspection.md#result-inspection). A discrepancy alone permits no paid correction outside verification mode. A satisfactory result ends the loop; never invent a defect or relax the original brief to justify a desired outcome.

Eligibility requires selected walk_through_and_verify, the actually disclosed allowance (at most **five additional paid attempts total per root request**), a known remaining budget, an observed mismatch and no hold/stop/error. A counted group shares this allowance across members and all correction descendants, not per image. Selecting the mode is sufficient authorization for these bounded corrections: do not ask for approval again after a failed visual check. No quality guarantee is implied. Retain the best inspected version and every earlier version.

For each eligible correction, record source/root, ordinal, child ID and stable request ID. Apply the [edit-purpose capability guard](#edit-purpose-capability), create one child with purpose:correction, and use [revision execution](saved-work.md#revision-execution) to change only the observed discrepancy. Preserve unaffected choices and original reference snapshots. A correction submits exactly one image with compose_generate, regardless of inherited groupCount.

Reconcile saved correction.root, parents/siblings, relevant history and group membership on recovery. Submitted, failed and unknown attempts all count conservatively; an already existing correction is tracked, not resubmitted. The backend reserves a shared slot before provider submission; reservation is not generation success. Branches, new IDs, mode changes or a false user_edit purpose cannot reset or bypass the cap. CorrectionBudgetSpentError (409), exhausted/unknown allowance, inspection/authorization/provider failure, uncertain submission or user stop ends correction spending. Deliver the best saved result with the actual remaining mismatch/uncertainty using [verification-stopped presentation](presentation-contract.md#response-states). No fresh-budget probe or conversational refund.

An actual user-requested change uses purpose:user_edit and is a distinct output, not a device for buying more automatic corrections. This distinction is governed by [revision intent](saved-work.md#revision-intent).

## Edit purpose capability

Before editing a verification-mode source, require the **actually exposed** compose_edit schema to accept purpose:correction and purpose:user_edit. If absent, do not call it, omit/inject purpose, change mode or reclassify the action. Deliver the saved result with the blocked-operation template and help:

**This Studio connection exposes an outdated edit tool. Refresh the plugin connection or start a new chat before verification edits can continue.**

Add **No corrective generation was submitted.** only if true. Preserve/reconcile earlier IDs. This is a connection/version fault, not BFL disconnection; never request the BFL key again. After refresh recheck the exposed schema and recover source/root/budget. Server tools/list tests or deployment alone do not prove that client refreshed. A non-verification source may use the older three-argument tool for one explicit user edit, never an automatic correction.

When a purpose validation failure occurs, use the original truthful purpose. A user_edit child spends no old correction root; a correction retains the saved original-output/group root.

## Retry requests outside verification mode

If a Surprise me/Walk through source receives a conditional retry-loop request, explain that it supports one explicit revision while automatic verification requires a new composition in verification mode. Do not silently submit one paid revision as a substitute, switch the source mode or relabel automatic work. Offer one explicit edit or the normal new-composition mode flow. If the user requests the latter, reuse available references/preferences, retain any lower requested attempt limit, and disclose it before mode confirmation. This is new requested work, not a reset of the old correction chain.
