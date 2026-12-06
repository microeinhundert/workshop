# Modes and generation

The [invariants and run loop](../SKILL.md#run-loop) apply throughout. Presentation is owned by [response states](presentation-contract.md#response-states), not this procedure.

## Mode guard

Ask the mode only while the draft awaits the user at `generationMode`; a saved mode stays saved across reads, resumes and reference changes, and changes only on an explicit request. Use exactly the catalog's two options in its order with its default preselected: **Surprise me** (`surprise_me`) and **Walk through** (`walk_through`), without Custom or Choose for me. Their radios are fixed in [choice body](choice-ui.md#choice-body).

## Mode execution

| Saved mode   | Creative decisions                                                                         |
| ------------ | ------------------------------------------------------------------------------------------ |
| surprise_me  | The draft awaits the assistant: decide every remaining creative stage in one plan (below). |
| walk_through | The draft awaits the user at each creative stage: ask it.                                  |

A Surprise me plan answers every creative stage that applies, in catalog order, from the actual reference pixels and the user's stated preferences, which stay binding. Each answer records a concrete meaning in its label and details (the actual outfit, pose and hair route), never "best choice". Use the returned reference tags, not assumed order, and resolve named [products](product-references.md) first. Surprise me never chooses a billable count: a request for several images without a number needs the user's [count](group-generation.md#count).

## Intent and preflight

| Current request                                                                     | Paid intent                                                                                                |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Create a composition and answer its mode or remaining decisions in this chat        | One output, or the user's [explicit count](group-generation.md#count).                                     |
| Clearly change a completed image                                                    | One [new child version](saved-work.md#revision-execution), unless a fresh count is requested.              |
| Repeat a completed image unchanged                                                  | A distinct [repeat operation](group-generation.md#repeat).                                                 |
| Eligible concrete revision_change, submit_held or continue_group callback           | Only the visibly disclosed operation under its [action guard](next-actions-and-results.md#paid-callbacks). |
| Invocation, upload, setting-only change, view/advice, bare resume or copied handoff | No new paid output.                                                                                        |

Choices and saves keep the active render request; a hold, save-only, prompt-only or stop request overrides it.

Before a fresh composition or revision is submitted, check: BFL connected; the draft awaits the assistant at `reviewAndGenerate` with `revisionPending:false` (a draft that awaits its `result` is tracked first); scene, person and requested references attached; complete caption and measured layout; requested resolution; required [products](product-references.md) resolved. A repeat instead validates its completed source snapshot under [repeat rules](group-generation.md#repeat).

Stable IDs: a submitted or attempted request keeps its ID for good. Reconcile a lost or unclear response from the draft's `awaiting` and `lastJob`; never replace an ID to escape uncertainty, a replayed callback or a failed or deleted job. The backend refuses a second individual request ID on a draft whose generation is running, finished or of uncertain outcome; after a failed or deleted one, a new ID on the same draft is a fresh attempt the user asks for, never an automatic retry. Group and repeat IDs have no such guard, so the same care applies to them.

## Single submission

After eligible preflight, call compose_generate({draftId,requestId}) once, then [poll](#polling). Groups and repeats use their [own submission procedures](group-generation.md), not single-member submissions. Claim submission only after backend confirmation.

An explicit Generate or Yes message routes through this same preflight and existing operation; it creates no separate confirmation gate. Duplicate callbacks reconcile their recorded outcome; distinct new requested outputs get distinct stable IDs.

## Polling

Immediately poll the submitted/existing IDs. If exposed, compose_poll accepts waitSeconds:20 and checks at a two-second cadence within that bounded window. Otherwise use single checks spaced by returned polling.retryAfterSeconds with an available wait helper; never invent arguments. Continue while polling.continuePolling; use [compact interruptible polling](context-and-recovery.md#compact-polling) where supported. Polling runs only while the host keeps the turn active: never promise later polling or a proactive message, and do not silently create an automation. Groups use [group polling](group-generation.md#poll).

Ready → read compose_result on the same IDs and [deliver](result-page-handoff.md#single-result). Stop on terminal Error, Failed, Request Moderated, Content Moderated, Task not found, Rejected or Deleted, or an actual authorization/provider/error/unknown-outcome boundary; use [failure handling](context-and-recovery.md#failures). Pending/Reasoning/Generating and a bounded-window end are active, not interruption or failure. A one-time status lookup is an information task and ends after that observation. User stop retains IDs without cancellation/deletion/refund or monitoring promises; a later resume immediately re-enters existing-job polling.
