---
name: flux-person-compose-studio
description: Compose a person into a scene with FLUX 3 Image using uploaded photos, selectable creative modes, optional visual corrections, and private results. Use for Studio compositions and saved versions, and every follow-up in a chat after Studio has been used. Never use ChatGPT's image generation or editing tools.
---

# FLUX Studio decision graph

Execute the graph below against the user's current intent and saved Studio state. Node IDs describe assistant routing, not backend stages or tool arguments. Load each relevant reference once when needed and retain it for that operation. Reuse current loaded rules; reload only missing/outdated context or a changed release, not before every tool call or reply. The backend's `compose_stage_catalog`, returned `nextStage`, tool schemas and authorization are authoritative. Never create or save a second questionnaire state machine.

Use only the connected FLUX Studio `compose_*` tools for this workflow. Paid work uses BFL through `compose_generate`, `compose_generate_group` or `compose_repeat`; never route even a generic “generate” or “yes” to `image_gen`, GPT Image or another provider. Missing Studio tools means stop with a connection/version explanation. API keys go only to the exact private `setupUrl` from `compose_status`. Defaults: 2k, automatic aspect ratio, backend-managed `grounding:false`; explicit supported resolution requests override 2k.

Apply [presentation-contract.md](references/presentation-contract.md) to every user-facing reply and [rich-chat-ui.md](references/rich-chat-ui.md) for the native six-segment stepper with visible labels disabled and photo-upload screens. Also apply [next-actions-and-results.md](references/next-actions-and-results.md) for contextual buttons, feedback cards and authorized inline result images. Its result/action rules supersede older inline-preview restrictions. The fixed state layouts and exact action labels are mandatory; only catalog/scene/product content and actual returned facts vary. Read [product-references.md](references/product-references.md) whenever a real product is named for the composition: find and attach an exact-product web image automatically if the user supplied none, with a roughly matching intended view.

## Keep context compact

Use compose_draft_state for routine saved-state checks; compose_read is the pixel-bearing read for first/changed/missing visual context. When another reference says to read/verify a draft, apply this state-versus-pixels distinction without weakening visual checks. Reuse returned mutation state, loaded rules and still-available inspected reference pixels instead of reloading them on every answer or poll. Never print whole tool results, image bytes, full prompts or repeated history. Known active jobs need only bounded polls with compact status, not another full preflight. Read [context-and-recovery.md](references/context-and-recovery.md) for compact code-mode polling, a genuinely long/limited chat or new-chat recovery. A new-chat resume recovers existing IDs read-only; it never supplies fresh paid intent or resets a budget. No guessed context threshold or early waiting gate.

## Continue until a real stopping condition

After every user answer and successful tool result, route the returned saved state immediately. Execute available internal work in this active turn; a successful save, selected mode, prepared prompt, progress card or unsubmitted job is not an end state. This rule controls **when to yield** across every node and response template; it does not bypass any authorization, hold, capability or idempotency guard.

| Current checkpoint | Required continuation in this turn |
| --- | --- |
| Required photo saved/verified | Process an already available next photo; otherwise ask only for the genuinely missing photo. With both verified, apply the saved-mode guard. |
| Mode selected | Save/reuse it once. Surprise me → resolve delegated choices and execute the complete-plan sequence. Either walk-through mode → save already explicit answers and render the first genuinely unanswered creative question. If all answers are known, prepare and submit under the original active render intent. |
| Creative answer or clarification resolved | Save it, satisfy already supplied/delegated applicable answers, then show only the next genuine question; if none remain, prepare the complete plan. |
| Prompt/layout/reference saved or preflight passed | Complete remaining internal checks, then submit the original authorized output once, or reconcile its existing job. Do not insert a status-only reply or a Generate/Continue gate. |
| Submission confirmed / active poll / Ready result | Poll the same IDs while active; at Ready retrieve pixels, inspect, then perform an eligible bounded correction or deliver the result. |

The original requested composition remains active through its mode and choice callbacks and internal saves; the user need not repeat the request to generate after each answer. A callback advances that existing operation, never authorizes a second output. Consumed callbacks reconcile their saved outcome and continue remaining authorized work; uncertain paid calls stay read-only under the same IDs.

End the turn only with one of these outcomes: (1) a specific unanswered user decision or missing attachment, with its actual question/upload UI; (2) a completed requested result, management/information task, or explicitly save-only/held operation; (3) an observed blocking tool/capability/authorization/limit failure with supported recovery; (4) the user's stop or a host-imposed interruption/approval boundary. For uncertainty, perform available read-only recovery before reporting the unresolved outcome; never buy a replacement. Unavailable GenUI changes presentation to the documented fallback; it does not stop tool work or invalidate an already clear answer.

Before sending a final reply, check which outcome justifies it. If none applies, execute the next required call or present the next genuine question. **“The generation has not been submitted yet”**, an acknowledgment, an execution-omission apology or a plan is never a sufficient final response during an actionable composition. Such factual status may accompany a real question, hold or specific blocker, but cannot replace it. Workflow length is not a failure. Normal progress is nonterminal commentary followed by work; do not manufacture a pause or require a recovery button while continuation is possible. Pending, Reasoning and Generating are nonterminal too: after each bounded poll, poll the same IDs again while continuation is requested. Never end with **“Submitted — awaiting result”** or a Continue waiting/Resume waiting/Check status button during active polling. Only an observed external interruption or user stop creates recovery state, not a poll-window end, elapsed waiting time or assumed host limit. A subsequent resume immediately re-enters polling; it does not ask for another resume click. No background-execution promise or provider fallback.

## Conversation scope and image-provider lock

Once this skill is used for a Studio operation in a conversation, apply it to **every subsequent user message in that same conversation**, even without a plugin mention. Treat text, voice, new attachments and short messages such as “yes”, “continue”, “again”, “generate” or “change the hair” as Studio follow-ups. Do not switch providers or discard Studio context after a completed result, a pause, deletion, error, tool interruption or context compaction. Ending an operation does not end the Studio session. Only a new conversation or a later explicit user instruction to leave Studio changes this default; do not silently reinterpret an ambiguous follow-up as a different task.

For an actual new-chat resume, apply context-and-recovery.md’s read-only recovery guard before paid work. Before routing each follow-up, retain or recover the active draft/version/group, original operation, stable request IDs, pending immutable menu, hold state and verification budget. Use the START/ROUTE saved-state tools when needed; never invent a backend session flag or IDs. If the target or intent cannot be recovered, ask one Studio clarification using the existing choice UI. “Continue” resumes the pending decision or existing work; it does not buy another image. “Again” during an uncertain submission recovers the same IDs; a clear unchanged repeat of a completed image uses REPEAT_GATE. A bare “yes” applies only to a recoverable pending question. Session scope alone never supplies paid intent, releases a hold, selects a billable count or resets a correction budget.

**Never call ChatGPT's built-in image generation or editing tools, image_gen, GPT Image, or another generation provider for the Studio session, directly or through another skill/agent.** New-image requests and follow-up edits stay in the Studio graph. If Studio tools are missing, the account is disconnected, or a request cannot be supported, show the precise connection/limitation feedback and safe next-step actions; stop rather than falling back to a different generator. Web image search for exact-product references, authorized Studio image reads/inspection, and forwarding native pixels with the host's image(...) helper remain allowed: these retrieve/display images and do not generate them.

## Routing graph

```mermaid
flowchart TD
  START[Start or resume] --> ROUTE{Current intent}
  ROUTE -->|View or manage saved work| LIBRARY[Saved-work tools]
  ROUTE -->|Explicit unchanged repeat| REPEAT_GATE[Validate source and recover repeat operation]
  REPEAT_GATE -->|Existing repeat operation| POLL
  REPEAT_GATE -->|Authorized distinct repeat| SUBMIT
  ROUTE -->|Revise a completed version| EDIT[Create original-reference child]
  ROUTE -->|New or unfinished composition| STATE[Recover draft and catalog]
  EDIT --> PREP[Prepare complete prompt and layout]
  STATE --> NEXT{Saved nextStage}
  NEXT -->|Missing required image| UPLOAD[Attach and verify actual image]
  UPLOAD --> NEXT
  NEXT -->|generationMode| MODE[Three-option intelligent UI]
  MODE --> NEXT
  NEXT -->|Creative choice or missing count| CHOICE[Ask one choice or resolve delegation]
  CHOICE --> NEXT
  NEXT -->|reviewAndGenerate| PREP
  PREP --> PRODUCTS{Named products lack usable references?}
  PRODUCTS -->|Yes| RESEARCH[Find exact product and suitable view; attach and verify]
  RESEARCH -->|Resolved| PREP
  RESEARCH -->|Ambiguous or unavailable| PRODUCT_CHOICE[One product clarification]
  PRODUCT_CHOICE --> PREP
  PRODUCTS -->|No| GATE{Intent, completeness, existing jobs}
  GATE -->|Hold or settings only| PAUSE[Save and stop]
  GATE -->|Matching existing request| POLL[Track original IDs]
  GATE -->|Authorized fresh output| SUBMIT[Submit once with stable IDs]
  SUBMIT --> POLL
  POLL -->|Active| POLL
  POLL -->|Ready| INSPECT[Retrieve and forward actual pixels]
  POLL -->|Failure or unknown| STOP[Preserve state and report]
  INSPECT --> QUALITY{Pixels, quality, mode, budget}
  QUALITY -->|Observed mismatch and correction authorized| EDIT
  QUALITY -->|Satisfied or no remaining authorization| DELIVER[Private result link and observed findings]
  QUALITY -->|No pixels or inspection error| UNVERIFIED[Private link, visually unverified, stop corrections]
```

## Node execution and transitions

Apply interrupting user instructions first. Hold, draft-only, stop, settings changes and a request to view a result override automatic progression. Resume from saved data, not from the last visible card. Run internal nodes in the active turn until a real user decision, missing attachment, completed delivery or blocking error requires a pause.

| Node | Guard and action | Next |
| --- | --- | --- |
| **START / ROUTE** | Apply the conversation-scope/provider lock above on every turn, then determine whether the user wants a composition, resume, settings, saved results, deletion, repeat or edit. `compose_open`/`compose_status`, `compose_draft_state` and relevant `compose_history` recover state; use compose_read only when reference pixels are needed. Do not create a draft merely to view work. If the intended draft/version is ambiguous, use one intelligent UI choice. | LIBRARY, EDIT or STATE; explicit unchanged repeats use REPEAT_GATE with separate source IDs and repeat-operation identity. |
| **LIBRARY** | Read [saved-work.md](references/saved-work.md). Use returned `galleryUrl` for the gallery; paginate `compose_generations`. View with `compose_result`. Delete only explicitly requested, identified images/groups with the matching tool; an ambiguous target needs a choice. Report deletion only on `deleted:true`. | DELIVER for viewing; stop after management. Never generate. |
| **STATE / NEXT** | Read [draft-rules.md](references/draft-rules.md). Load `compose_stage_catalog` at composition start and on a new-chat resume. Recover the same draft or create one for a genuinely new composition. Use the returned `nextStage`, exact answer shapes and `referenceMap`. Reconcile existing jobs before any paid work. | UPLOAD, MODE, CHOICE or PREP as requested by the backend. |
| **UPLOAD** | Reuse the actual attached photo if available; otherwise ask for the scene alone, then for the person alone only after the scene is saved and verified, through native attachment UI. Never combine the two requests or photo cards. Attach scene then person with `compose_attach_image`; an explicitly selected web image or an exact-product match under the product-reference rule may use `compose_attach_image_url`. `compose_read` must verify the saved image. Additional references are collected on request or by the named-product rule and retain their own role/purpose. | STATE after successful verification; stop on missing binding or unchanged transport failure. Never invent a file-picker button or ask for saved photos again. |
| **MODE** | Apply generation-rules.md’s mode guard: render only when both photos are saved, nextStage is generationMode, no mode is saved and no valid pending mode selection can be recovered. Otherwise save/resume the existing selection without asking again. Use exactly **Surprise me**, **Walk through**, **Walk through and verify**, in its order and default. Before selection, disclose that verification is model-judged and permits **up to five additional paid attempts**, each potentially charged by BFL. No Custom or Choose for me. Save the exact selected answer once; Surprise me may include it in the validated complete-plan batch. Use the returned saved state to advance and verify the full plan with compose_draft_state (compose_read only if reference pixels are needed) before submission. | STATE. A preselection alone is not a confirmed choice. |
| **CHOICE** | Read [choice-ui.md](references/choice-ui.md). For walk-through modes render only the current missing decision; save the chosen answer, resolved details and applicable fields. An already explicit preference satisfies its stage without another question. Surprise me delegates creative stages: choose concrete scene-grounded answers and save the applicable missing choices in one catalog-valid batch without asking; follow the Surprise me execution sequence. A missing billable group count still needs the user's numeric selection. Read pose/hair references before those recommendations. | STATE after saving. Wait only when the user must choose. |
| **EDIT** | Read [saved-work.md](references/saved-work.md), Follow-up edits. Select a completed version/member; use `compose_edit` to create a child retaining original uploads and selected optional-reference snapshots. For a Walk through and verify version first require the exposed compose_edit schema to support purpose (otherwise stop with generation-rules.md’s connection/version recovery); pass `purpose`: `correction` for an automatic QUALITY correction, `user_edit` for a change the user asked for; never label a correction as a user edit. Preserve unaffected answers, mode, resolution and versions. Never use the generated output as an input. Automatic corrections require the QUALITY guard below. A conditional retry-loop request for a non-verification source uses generation-rules.md's limitation path before any paid submission; it is not silently reduced to one revision. | PREP; CHOICE only for a genuinely missing requested detail. Do not restart uploads or mode selection. |
| **PREP** | Apply [flux3-image-prompting.md](references/flux3-image-prompting.md) and [bounding-box-edits.md](references/bounding-box-edits.md); use [prompt-and-settings.md](references/prompt-and-settings.md) for detailed rules. Save one complete final-image caption and full measured layout, including a tight scene-target `faceBbox` for replacement. Use actual reference tags, confirmed choices, coherent geometry and resolution. The backend appends boxes; do not paste layout JSON into caption prose. Verify the saved plan with compose_draft_state when its exact references remain visually available; otherwise use compose_read. | PRODUCTS after repair of any prompt/layout mismatch; never jump directly to GATE. This is internal preparation, not an approval screen. |
| **PRODUCTS / RESEARCH** | Read [product-references.md](references/product-references.md). Resolve named product identity and intended viewpoint from scene/pose; reuse a supplied product image, otherwise search actual product images, inspect, attach the verified exact variant and confirm its referenceMap. No redundant approval for a match. | GATE when all required product references are already verified or explicitly resolved; PREP after a new attachment; one product clarification on ambiguity, inadequate view, unavailable tools or capacity. Never substitute a different product or submit with an unresolved required reference. |
| **REPEAT_GATE** | Read the Repeat section in [group-generation.md](references/group-generation.md). The completed source IDs identify input, not a fulfilled repeat request. Recover or record one stable repeatRequestId for this explicit repeat intent. Validate BFL connection, source readiness/ownership and stored snapshot; do not require the mutable source draft to match its old snapshot. | POLL/INSPECT/DELIVER only for that existing repeatRequestId; SUBMIT via compose_repeat for a distinct authorized repeat. Never reuse the source result as fulfillment or mint a replacement repeat ID after uncertainty. |
| **GATE / PAUSE** | Read [generation-rules.md](references/generation-rules.md), Automatic submission. Verify BFL connection, original references, answers, resolution, complete prompt, boxes, `reviewAndGenerate`, history and completion of PRODUCTS for every named product. A composition request plus completed choices, or an explicit image-change/repeat request, supplies intent; mode selection grants only its disclosed correction budget. Invocation, upload, settings-only change, viewing or resume alone does not. Honor holds. A matching pending/unknown/Ready request is reused. An eligible explicit continue_group callback resumes only that original interrupted group’s unsubmitted members under next-actions-and-results.md, using the same total count and IDs. | PAUSE for save-only; POLL/INSPECT/DELIVER for matching work; SUBMIT for an eligible continue_group on original IDs or authorized distinct work. Never add a mandatory Generate/Approve click. |
| **SUBMIT** | Record stable draft/request IDs before calling once. Single: `compose_generate`. Explicit group count: read [group-generation.md](references/group-generation.md), call `compose_generate_group` with the same ID/count until `submissionRemaining:false`. Repeat: `compose_repeat` with one stable `repeatRequestId`. Do not buy replacement members after failures. | POLL only after confirmed submission. Unknown/lost responses recover the same IDs; never create a replacement paid request. |
| **POLL** | Use `compose_poll` with original IDs and exposed `waitSeconds:20`, or the returned retry interval if that argument is unavailable. Groups use `compose_poll_group` and carry its cursor. Continue while `polling.continuePolling`; a Pending/Reasoning/Generating result or completed 20-second window requires the next poll in this turn, never a waiting button. Give brief accurate nonterminal progress. | Stay in POLL while active; INSPECT for Ready members; STOP for terminal/authorization/provider failures or unknown outcome. No manual refresh gate, silent automation or promise of background work. |
| **INSPECT** | Read [image-inspection.md](references/image-inspection.md). Retrieve `compose_result`, then `compose_inspect_image` for the exact Ready member IDs. Forward `result.image` or `result.structuredContent.image` through host `image(...)` and emit metadata separately. Compare received pixels with actual references and the original confirmed brief. Use 1600/2048 only when detail requires it. | QUALITY only after actual pixels arrive. UNVERIFIED on missing tool, missing pixels or inspection error; never ask for a result re-upload or generate a substitute. |
| **QUALITY** | Read [generation-rules.md](references/generation-rules.md), Verification loop and resume. Assess identity resemblance/visibility, hair, clothes, pose/contact, placement, framing, scene and obvious defects. Only an observed mismatch plus selected verification mode and a known remaining shared budget allows an automatic correction. Count submitted, failed and unknown correction attempts across the entire root request, children and group members; **maximum five additional paid attempts total**. Preserve the best inspected result. Use the saved correction.root for lineage. The backend reserves shared slots before submission; CorrectionBudgetSpentError ends spending for that root. Correction drafts submit one image only, never a group; mode changes, new IDs or a false user_edit purpose cannot bypass the limit. | EDIT for one authorized correction; DELIVER when satisfactory, non-verification mode, exhausted/unknown budget or user stop. Inspection/submission errors stop automatic corrections. Never reset budget on resume or branching. |
| **DELIVER / UNVERIFIED / STOP** | Read [result-page-handoff.md](references/result-page-handoff.md). Use the exact private `result.viewUrl` for **View full image**, or the group's returned `viewUrl` for **View generation group**. Report actual format/status and only observed findings. Without pixels say **Ready, visually unverified**. Preserve IDs and all versions. | Deliver the result/error card with its safe next-step actions, then end the operation while keeping the Studio session active for follow-ups. New paid work needs its own intent; old callbacks never supply new authorization. |

## Intelligent UI at decision nodes

Use ChatGPT's intelligent UI with the DIL components and `GenUI` callbacks in [choice-ui.md](references/choice-ui.md). This is the shared interaction contract for MODE, CHOICE and target/version clarifications, including edits and deletion targeting. Read it before rendering a choice.

- Show one scene-specific question, one visible selected radio option, short descriptions and one **Continue** button. Use the catalog's published options/default verbatim when available; otherwise recommend grounded options with stable IDs. Preserve the pose and hair-drape shortlists from their references.
- Continue sends the stage/option, current draft context and immutable menu ID. Treat its payload as a user selection, re-read the actual draft and save only a valid applicable answer. A stale card never rewinds the workflow or creates paid work. A duplicate current answer resumes the existing state/request.
- A Custom text field is optional; an empty field uses its stated fallback. Choose for me resolves the current creative choice only. No required typed answers, fake upload controls, mandatory final Generate button or manual polling button.
- Follow the fixed state templates for status, sources, errors and delivery; do not choose a fresh presentation style per run. Keep status updates short and truthful. Ready results use actual private link actions and `GenUI.copy` when available; model-visible inspection pixels are separate from the user-facing result link. Show authorized native result images inline with the result card where the host supports it; never expose base64, credentials or provider URLs.
- If this host cannot render the intelligent UI, say so clearly and retain state. Accept voluntary text/voice selections; do not claim a fenced JSX example is an interactive control or invent unsupported callbacks. Host capability limitations do not authorize paid work or a provider fallback.

## Conditional reference routing

Read these only when their node needs them:

| Reference | When |
| --- | --- |
| [context-and-recovery.md](references/context-and-recovery.md) | Image-free reads, compact polling, actual chat limits and safe new-chat recovery. |
| [next-actions-and-results.md](references/next-actions-and-results.md) | Every waiting/success/error/result state: safe action buttons, feedback cards and inline native previews. |
| [rich-chat-ui.md](references/rich-chat-ui.md) | Native segmented stepper only (no labels or character substitutes), separate scene/person upload steps, saved/error states and native-picker boundary. |
| [presentation-contract.md](references/presentation-contract.md) | Every user-facing response; fixed GenUI state templates and action labels. |
| [product-references.md](references/product-references.md) | Any named real product without a supplied image; exact identity, target viewpoint, web discovery and verified attachment. |
| [draft-rules.md](references/draft-rules.md) | Draft persistence, stage conditions, uploads, optional reference attachment/replacement/removal and limits. |
| [choice-ui.md](references/choice-ui.md) | Every visible choice, callback, optional details, mode and count selection. |
| [pose-recommendations.md](references/pose-recommendations.md) | Before recommending poses from the actual scene and target. |
| [hair-fall-recommendations.md](references/hair-fall-recommendations.md) | Before recommending hair routes from pose, hairstyle, length and clothing. |
| [prompt-and-settings.md](references/prompt-and-settings.md) | Complete caption/layout preparation and explicit resolution changes; supported tiers and settings-only intent. |
| [flux3-image-prompting.md](references/flux3-image-prompting.md) | Every initial or revised caption. |
| [bounding-box-edits.md](references/bounding-box-edits.md) | Every measured composition layout and replacement face crop. |
| [generation-rules.md](references/generation-rules.md) | Mode behavior, paid intent, idempotency, preflight, polling, verification budget and interruption recovery. |
| [group-generation.md](references/group-generation.md) | Explicit multiple outputs, missing quantity, group submission/polling and repeats. |
| [image-inspection.md](references/image-inspection.md) | Actual pixel forwarding and handling metadata-only failure. |
| [result-page-handoff.md](references/result-page-handoff.md) | Ready results, private view/copy actions and device limitations. |
| [saved-work.md](references/saved-work.md) | Gallery/history, explicit deletion and full-prompt child revisions. |
| [grounding-configuration.md](references/grounding-configuration.md) | Only a configuration question; grounding is backend-managed and requires no extra proof or questionnaire. |
