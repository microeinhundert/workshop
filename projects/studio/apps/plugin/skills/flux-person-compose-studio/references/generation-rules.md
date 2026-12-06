# Modes and generation

The [invariants and run loop](../SKILL.md#run-loop) apply throughout. Presentation is owned by [response states](presentation-contract.md#response-states), not this procedure.

## Mode guard

The draft card asks the mode with its two buttons once both photos are saved: **Surprise me** (`surprise_me`) and **Walk through** (`walk_through`), the catalog's two options, without Custom or Choose for me; it saves the choice and posts `mode_chosen`. A saved mode stays saved across reads, resumes and reference changes, and changes only on an explicit request. A mode typed or spoken in chat is saved at once in its own compose_update with only that answer, before any pixel read or plan, never batched with the plan; where the card is unavailable, its radios are fixed in [choice body](choice-ui.md#choice-body).

## Mode execution

| Saved mode   | Creative decisions                                                                         |
| ------------ | ------------------------------------------------------------------------------------------ |
| surprise_me  | The draft awaits the assistant: decide every remaining creative stage in one plan (below). |
| walk_through | The draft awaits the user at each creative stage: ask it.                                  |

A Surprise me plan answers every creative stage that applies, in catalog order, from the actual reference pixels and the user's stated preferences, which stay binding. Each answer records a concrete meaning in its label and details (the actual outfit, pose and hair route), never "best choice". Use the returned reference tags, not assumed order, and resolve named [products](product-references.md) first. Surprise me never chooses a billable count: a request for several images without a number needs the user's [count](group-generation.md#count).

## Intent and preflight

| Current request                                                                                                             | Paid intent                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Create a composition and choose its mode (the card's `mode_chosen` or typed) or answer its remaining decisions in this chat | One output, or the user's [explicit count](group-generation.md#count).                                     |
| Clearly change a completed image                                                                                            | One [new child version](saved-work.md#revision-execution), unless a fresh count is requested.              |
| Repeat a completed image unchanged                                                                                          | A distinct [repeat operation](group-generation.md#repeat).                                                 |
| Eligible concrete revision_change, submit_held or continue_group callback                                                   | Only the visibly disclosed operation under its [action guard](next-actions-and-results.md#paid-callbacks). |
| Invocation, upload, setting-only change, view/advice, bare resume or copied handoff                                         | No new paid output.                                                                                        |

Choices and saves keep the active render request; a hold, save-only, prompt-only or stop request overrides it.

Before a fresh composition or revision is submitted, check: BFL connected; the draft awaits the assistant at `reviewAndGenerate` with `revisionPending:false` (a draft that awaits its `result` is tracked first); scene, person and requested references attached; complete caption and measured layout; requested resolution; required [products](product-references.md) resolved. A repeat instead validates its completed source snapshot under [repeat rules](group-generation.md#repeat).

Stable IDs: a submitted or attempted request keeps its ID for good. Reconcile a lost or unclear response from the draft's `awaiting` and `lastJob`; never replace an ID to escape uncertainty, a replayed callback or a failed or deleted job. The backend refuses a second individual request ID on a draft whose generation is running, finished or of uncertain outcome; after a failed or deleted one, a new ID on the same draft is a fresh attempt the user asks for, never an automatic retry. Group and repeat IDs have no such guard, so the same care applies to them.

## Single submission

After eligible preflight, call compose_generate({draftId,requestId}) once. Its result card tracks the generation, so the turn ends on the confirmation ([run loop](../SKILL.md#run-loop), step 7). Groups and repeats use their [own submission procedures](group-generation.md), not single-member submissions. Claim submission only after backend confirmation. After a lost or unclear response read the draft first: `awaiting: result` is recorded, `awaiting: assistant` submits the same ID again.

An explicit Generate or Yes message routes through this same preflight and existing operation; it creates no separate confirmation gate. Duplicate callbacks reconcile their recorded outcome; distinct new requested outputs get distinct stable IDs.

## Polling

Poll only when the user asks for the status or result of an existing single generation, or for a group or repeat. If exposed, compose_poll accepts waitSeconds:20 and checks at a two-second cadence within that bounded window. Otherwise use single checks spaced by returned polling.retryAfterSeconds with an available wait helper; never invent arguments. Continue while polling.continuePolling; use [compact interruptible polling](context-and-recovery.md#compact-polling) where supported. Polling runs only while the host keeps the turn active: never promise later polling or a proactive message, and do not silently create an automation. Groups use [group polling](group-generation.md#poll).

Ready → read compose_result on the same IDs and [deliver](result-page-handoff.md#single-result). Stop on terminal Error, Failed, Request Moderated, Content Moderated, Task not found, Rejected or Deleted, or an actual authorization/provider/error/unknown-outcome boundary; use [failure handling](context-and-recovery.md#failures). Pending/Reasoning/Generating and a bounded-window end are active, not interruption or failure. A one-time status lookup is an information task and ends after that observation. User stop retains IDs without cancellation/deletion/refund or monitoring promises; a later resume immediately re-enters existing-job polling.
