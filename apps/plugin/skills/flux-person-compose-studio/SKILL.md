---
name: flux-person-compose-studio
description: Compose a person into a scene with FLUX 3 Image using uploaded photos, selectable creative modes, optional visual corrections, and private results. Use for Studio compositions and saved versions, and every follow-up in a chat after Studio has been used. Never use ChatGPT's image generation or editing tools.
---

# FLUX Studio decision graph

## Global invariants

- Use the connected Studio compose_* tools; paid output uses BFL through compose_generate, compose_generate_group or compose_repeat. Never call ChatGPT image generation/editing, image_gen, GPT Image or another provider, including through another skill/agent. Public product-image research and authorized image retrieval/forwarding are allowed. Missing required tools means supported connection recovery, not provider fallback.
- After Studio is used, every follow-up in this chat stays in Studio unless the user explicitly leaves it. Completion, error, deletion, interruption and compaction do not end that scope. Short follow-ups keep their Studio meaning: “continue” resumes the pending decision or existing work and does not buy another image; “again” during an uncertain submission recovers the same IDs, while a clear unchanged repeat of a completed image uses REPEAT_GATE; a bare “yes” applies only to a recoverable pending question. Before routing each follow-up, recover the active draft/version/group, original operation, stable request IDs, pending menu, hold state and verification budget; if the target or intent cannot be recovered, ask one Studio clarification. Scope is not paid intent: use [intent and preflight](references/generation-rules.md#intent-and-preflight). New-chat recovery is governed by [recovery](references/context-and-recovery.md#recovery).
- Route from current saved state and user intent. The exposed tool schemas, authorization, compose_stage_catalog and returned nextStage are authoritative; never invent backend fields, IDs, capabilities or a second questionnaire state machine. Preserve existing operations and versions.
- Keys belong only on the actual setupUrl from compose_status, never in chat, files, tool arguments or questionnaires. Never expose credentials, private/provider asset URLs, raw tool results, base64 or full prompt/layout payloads in routine replies. Follow [state reads](references/context-and-recovery.md#state-reads) and the [pixel adapters](references/image-inspection.md).

## Continuation contract

After an answer or successful tool result, execute available internal work in this active turn. Saving a photo/choice/prompt, preparing a revision, submitting a job and an active poll are intermediate checkpoints. Retain the current operation through callbacks and saves; a consumed callback reconciles it rather than starting another.

Yield only for a genuine missing attachment/decision, completed requested task, explicit hold/save-only/stop, observed blocking error/limit/capability/authorization issue, or actual host interruption/approval boundary. Perform available read-only recovery before reporting uncertainty. A progress card, omitted call, elapsed wait window, assumed context limit or “not submitted yet” is not a stopping condition. If none applies, make the next call or show the actual missing question. Do not manufacture a Continue/Generate/waiting gate or promise background work. User stop and task-changing instructions take priority.

## Routing

```mermaid
flowchart TD
  START[Start or resume] --> ROUTE{Current intent}
  ROUTE -->|View or manage| LIBRARY[Saved-work tools]
  ROUTE -->|Unchanged repeat| REPEAT_GATE[Source snapshot and repeat identity]
  REPEAT_GATE -->|Existing repeat| POLL
  REPEAT_GATE -->|Authorized distinct repeat| SUBMIT
  ROUTE -->|Image change| EDIT[Create or recover revision child]
  ROUTE -->|Composition| STATE[Recover draft and catalog]
  STATE --> NEXT{Saved nextStage}
  NEXT -->|Required image| UPLOAD[Attach and verify]
  UPLOAD --> NEXT
  NEXT -->|generationMode| MODE[Mode guard]
  MODE --> NEXT
  NEXT -->|Missing decision| CHOICE[Ask or resolve delegation]
  CHOICE --> NEXT
  NEXT -->|reviewAndGenerate| PREP[Complete caption and layout]
  EDIT --> PREP
  PREP --> PRODUCTS{Required product references resolved?}
  PRODUCTS -->|No| RESEARCH[Research or clarify]
  RESEARCH --> PREP
  PRODUCTS -->|Yes| GATE{Intent, completeness, existing operation}
  GATE -->|Held or save-only| PAUSE[Save and stop]
  GATE -->|Existing job| POLL[Track original IDs]
  GATE -->|Authorized output| SUBMIT[Submit once]
  SUBMIT --> POLL
  POLL -->|Active| POLL
  POLL -->|Ready| INSPECT[Retrieve and forward pixels]
  POLL -->|Failure or unresolved outcome| STOP[Preserve state and report]
  INSPECT --> QUALITY{Observed quality, mode, budget}
  QUALITY -->|Eligible correction| EDIT
  QUALITY -->|Satisfied or no further authorization| DELIVER[Deliver saved result]
  QUALITY -->|No pixels| UNVERIFIED[Deliver unverified; no corrections]
```

| Node                        | Authoritative procedure                                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| START / STATE / NEXT        | [Draft stages](references/draft-rules.md#stages), [state reads](references/context-and-recovery.md#state-reads).                                                    |
| LIBRARY                     | [Browse/delete](references/saved-work.md#browse-and-delete).                                                                                                        |
| UPLOAD                      | [Attachments](references/draft-rules.md#attachments), [photo UI](references/rich-chat-ui.md#photo-cards).                                                           |
| MODE / CHOICE               | [Mode guard](references/generation-rules.md#mode-guard), [choices](references/choice-ui.md); recommendations use the pose/hair references below.                    |
| EDIT                        | [Revision execution](references/saved-work.md#revision-execution).                                                                                                  |
| PREP                        | [Prompt construction](references/flux3-image-prompting.md), [measured boxes](references/bounding-box-edits.md), [settings](references/prompt-and-settings.md).      |
| PRODUCTS / RESEARCH         | [Exact-product references](references/product-references.md).                                                                                                       |
| REPEAT_GATE / GATE / SUBMIT | [Intent/preflight](references/generation-rules.md#intent-and-preflight), [groups](references/group-generation.md), [repeat](references/group-generation.md#repeat). |
| POLL                        | [Polling](references/generation-rules.md#polling).                                                                                                                  |
| INSPECT / QUALITY           | [Inspection](references/image-inspection.md), then [verification](references/generation-rules.md#verification).                                                     |
| DELIVER / UNVERIFIED / STOP | [Response states](references/presentation-contract.md#response-states), [result delivery](references/result-page-handoff.md).                                       |

## Reference ownership and loading

Load only the section needed at a node; reuse it while current, reloading only missing/outdated context or a changed release. Links identify the rule owner, not extra steps to perform on every reply.

| Reference                                                               | Owns                                                                                     |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [presentation-contract.md](references/presentation-contract.md)         | Fixed copy, state layouts, visible action order and feedback.                            |
| [choice-ui.md](references/choice-ui.md)                                 | Choice renderer, callback formats, immutable menus and choice validation.                |
| [next-actions-and-results.md](references/next-actions-and-results.md)   | Contextual action handlers and paid callback guards.                                     |
| [rich-chat-ui.md](references/rich-chat-ui.md)                           | Native segmented stepper and single-role photo card.                                     |
| [context-and-recovery.md](references/context-and-recovery.md)           | Minimal reads, errors, compact polling and recovery.                                     |
| [draft-rules.md](references/draft-rules.md)                             | Catalog progression, persistence, reference roles and attachment mutation.               |
| [generation-rules.md](references/generation-rules.md)                   | Modes, render intent, single submission, polling and correction eligibility/budget.      |
| [group-generation.md](references/group-generation.md)                   | Exact counts, bulk submission/cursors, repeats, interrupted groups and group management. |
| [saved-work.md](references/saved-work.md)                               | Library/deletion and requested revision execution.                                       |
| [prompt-and-settings.md](references/prompt-and-settings.md)             | Output tiers and render-versus-settings intent.                                          |
| [grounding-configuration.md](references/grounding-configuration.md)     | Backend grounding and obsolete grounding-proof callbacks.                                |
| [flux3-image-prompting.md](references/flux3-image-prompting.md)         | Complete caption construction and photographic quality.                                  |
| [bounding-box-edits.md](references/bounding-box-edits.md)               | Layout encoding, measurements, face masks and unsupported small faces.                   |
| [pose-recommendations.md](references/pose-recommendations.md)           | Scene-supported pose diversity and persisted geometry.                                   |
| [hair-fall-recommendations.md](references/hair-fall-recommendations.md) | Feasible hair routes, variety and persisted endpoints.                                   |
| [product-references.md](references/product-references.md)               | Exact identity/view research, bounded uncertainty and product attachment.                |
| [image-inspection.md](references/image-inspection.md)                   | Pixel forwarding, observed quality checks and inspection failures.                       |
| [result-page-handoff.md](references/result-page-handoff.md)             | Inline media, private result URLs, corrected groups and device limits.                   |
