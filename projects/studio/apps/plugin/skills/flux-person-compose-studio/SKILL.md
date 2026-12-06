---
name: flux-person-compose-studio
description: Compose a person into a scene with FLUX 3.1 Image using uploaded photos, selectable creative modes, optional visual corrections, and private results. Use for Studio compositions and saved versions, and every follow-up in a chat after Studio has been used. Never use ChatGPT's image generation or editing tools.
---

# FLUX Person Compose Studio

## Invariants

- Paid images come only from the connected Studio tools: compose_generate, compose_generate_group and compose_repeat, all billed by BFL. Never call ChatGPT image generation or editing, image_gen, GPT Image or another provider, including through another skill or agent. Public product-image research and forwarding authorized images are allowed. If a required Studio tool is missing from this chat, say which one and stop instead of switching provider; a failed call or a picture you cannot see is not a missing tool.
- Once Studio has been used, every follow-up in this chat stays in Studio until the user explicitly leaves it. Completion, errors, deletion and compaction do not end that scope.
- Tool schemas, compose_stage_catalog and each draft's `nextStage` and `awaiting` are authoritative. Never invent fields, IDs, capabilities or a second questionnaire.
- The BFL key goes only through the actual `setupUrl` from compose_status, never into chat, files or tool arguments. Never show credentials, private or provider asset URLs, raw tool results, base64 or full prompt/layout payloads in routine replies.

## Run loop

A composition is one operation that runs from the user's last answer to a delivered image **inside the current turn**. Every tool result is a step in that loop, not a reply.

1. Recover: read compose_status. Continue the chat's draft (compose_draft_state), or start a new composition with compose_create. Uploads and choices need no BFL connection; only step 5 does. Read compose_stage_catalog once per chat and reuse it. Read reference pixels with compose_read only when they are not yet inspected in this chat or have changed ([saved reference pixels](references/image-inspection.md#saved-reference-pixels)).
2. Apply what the user sent. Photos reach Studio only through the upload button of the draft card, scene before person; a photo attached in the chat is not saved, and a `FLUX ui: action=photo_saved` message continues the workflow ([attachments](references/draft-rules.md#attachments)); a snapshot ID anywhere in the message, a saved snapshot the user names, a request for favorites or a user with no scene photo takes the [snapshot scene](references/snapshot-scenes.md) path instead of an upload. A choice callback or a typed or spoken answer that names an option selects it, misspelt or not: "Suprise me" is `surprise_me`. Ask again only when the text fits two options or none. Keep every preference stated alongside it ("dress her for 18 °C travel") for the plan.
3. Follow `awaiting`: each draft a tool returns says what comes next:
   - `user`: ask exactly that stage ([choices](references/choice-ui.md), [photo cards](references/rich-chat-ui.md#photo-cards)) and end the turn.
   - `assistant` at a creative stage (Surprise me): decide every remaining creative stage yourself from the reference pixels and the user's preferences ([mode execution](references/generation-rules.md#mode-execution)), then go to step 4.
   - `assistant` at `reviewAndGenerate`: go to step 4.
   - `result`: `lastJob` is already submitted from this draft. Go to step 7 with it; while that generation is running, finished or of uncertain outcome the backend refuses any other request ID, and a change to its image is a [revision](references/saved-work.md#revision-execution). If the poll finds no such generation, submit that same ID again. If it failed or was deleted and the user asks to try again, submit a new request ID from this draft.
4. Save the complete plan in one compose_update: the unsaved mode, every decided answer in catalog order, the complete [caption](references/flux31-image-prompting.md), the measured [boxes](references/bounding-box-edits.md) and the resolution ([settings](references/prompt-and-settings.md)). A validation error names what to repair; fix that on the same draft and save again.
5. Verify once: the returned draft is the verification read: `awaiting` is `assistant` at `reviewAndGenerate`, `revisionPending` is false, the caption and boxes are the ones you sent, and the [layout check](references/bounding-box-edits.md#before-submitting) passes. Read again only after a reference changed or a save failed. Then run [preflight](references/generation-rules.md#intent-and-preflight); when BFL is not connected, show the [connect state](references/presentation-contract.md#response-states) and end the turn.
6. Submit once: pick one request ID, show it in the progress text, and call compose_generate({draftId, requestId}), or for a user-requested count compose_generate_group with that count ([group submission](references/group-generation.md#submit)). That ID belongs to this operation: after a lost or unclear response, read the draft: `awaiting: result` means it was recorded, so poll its `lastJob`; `awaiting: assistant` means nothing was sent, so submit the same ID again.
7. Poll the same IDs until Ready or a terminal status: compose_poll for one image ([polling](references/generation-rules.md#polling)), compose_poll_group for a group ([group polling](references/group-generation.md#poll)).
8. Inspect with compose_result, then compose_inspect_image on the same IDs, whose image arrives with the tool result ([result inspection](references/image-inspection.md#result-inspection)); a group inspects each Ready member by its own IDs. Compare them with the references and the brief, and report real mismatches. Under Walk through and verify, an observed mismatch with budget left starts a correction: a compose_edit child that awaits the assistant and runs steps 4–8 again ([verification](references/generation-rules.md#verification)). The other modes never correct automatically.
9. Deliver the image, one observed-fit sentence and the exact `viewUrl` ([result delivery](references/result-page-handoff.md#single-result), [response states](references/presentation-contract.md#response-states)).

**The turn ends only when** a draft awaits the user, a clarification only the user can settle is due (ambiguous product, count or target), the user asked to hold, save only or stop, the result is delivered, a typed error or missing capability blocks the next call, or the host interrupts. A save, a verification read, a submission, an active poll, a progress message or a described plan never ends it. Never invent a Continue, Generate or waiting gate, and never promise background work.

**Paid intent.** Answering the mode for a new composition in this chat requests one image; an explicit count requests a [group](references/group-generation.md). A bare invocation, upload, setting change, view or resume requests nothing: when a new chat recovers a draft that awaits the assistant at `reviewAndGenerate` and the conversation shows no render request, offer the [held submission](references/next-actions-and-results.md#held-submission) instead of submitting.

## Other intents

| Request                                       | Procedure                                                                                                                                                   |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change a finished image                       | [Revision execution](references/saved-work.md#revision-execution): compose_edit creates a child that awaits the assistant, then steps 4–9 run on the child. |
| Same image again, unchanged                   | [Repeat](references/group-generation.md#repeat).                                                                                                            |
| Several images                                | [Groups](references/group-generation.md).                                                                                                                   |
| A named real product in the picture           | [Product references](references/product-references.md), before step 4.                                                                                      |
| View, list or delete saved work               | [Saved work](references/saved-work.md#browse-and-delete).                                                                                                   |
| Resume after an interruption or in a new chat | [Recovery](references/context-and-recovery.md#recovery): track existing IDs read-only; never buy a replacement.                                             |

## References

Read a reference when its step comes up, one at a time, and reuse it for the rest of the chat.

| Reference                                                               | Owns                                                                 |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [presentation-contract.md](references/presentation-contract.md)         | Screen copy, layouts and the actions of every response state.        |
| [choice-ui.md](references/choice-ui.md)                                 | The choice renderer, callback payloads and menu validation.          |
| [next-actions-and-results.md](references/next-actions-and-results.md)   | Contextual actions and the three paid callbacks.                     |
| [rich-chat-ui.md](references/rich-chat-ui.md)                           | The segmented stepper, the chat cards and the photo cards.           |
| [context-and-recovery.md](references/context-and-recovery.md)           | Minimal reads, failures, compact polling and recovery.               |
| [draft-rules.md](references/draft-rules.md)                             | Answer persistence, reference roles and attachments.                 |
| [generation-rules.md](references/generation-rules.md)                   | Modes, preflight, submission, polling and verification corrections.  |
| [group-generation.md](references/group-generation.md)                   | Counts, group submission and polling, repeats and group management.  |
| [snapshot-scenes.md](references/snapshot-scenes.md)                     | Snapshot IDs, favorites and search as the scene, licence and claims. |
| [saved-work.md](references/saved-work.md)                               | Library, deletion and revisions.                                     |
| [prompt-and-settings.md](references/prompt-and-settings.md)             | Output resolution.                                                   |
| [grounding-configuration.md](references/grounding-configuration.md)     | Backend grounding.                                                   |
| [flux31-image-prompting.md](references/flux31-image-prompting.md)       | The complete caption.                                                |
| [bounding-box-edits.md](references/bounding-box-edits.md)               | Layout rows, measurement, face boxes and the layout check.           |
| [pose-recommendations.md](references/pose-recommendations.md)           | Scene-supported poses.                                               |
| [hair-fall-recommendations.md](references/hair-fall-recommendations.md) | Feasible hair routes.                                                |
| [product-references.md](references/product-references.md)               | Exact-product research and attachment.                               |
| [image-inspection.md](references/image-inspection.md)                   | Reading pixels and judging results.                                  |
| [result-page-handoff.md](references/result-page-handoff.md)             | Result media, private result pages and group delivery.               |
