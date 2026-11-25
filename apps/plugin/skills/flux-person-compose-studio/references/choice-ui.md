# ChatGPT intelligent UI — selectable choices

Read [presentation-contract.md](presentation-contract.md) and [next-actions-and-results.md](next-actions-and-results.md) before rendering. Its response-state templates control heading, field order and action labels; this file controls choice mechanics.

Use ChatGPT's intelligent UI with the DIL components and `GenUI.issueNewTurn` callbacks below. Render these as live controls, not as a fenced source listing in the user-facing reply. Use this exact structure for **every choice stage of the Studio's stage catalog** (`compose_stage_catalog`), for contextual refinements and for follow-up changes. One genuine question per assistant turn, asking the draft's `nextStage` unless the user asks for an optional stage. Saving an answer does not consume the turn: run automatic transitions first, then ask the next actually missing decision or complete the requested work. Never render an unclickable list of options or ask users to type a phrase or number to proceed.

The examples below show choice bodies. Prepend exactly one actual native segmented stepper, with visible labels disabled, using the host-schema contract in [rich-chat-ui.md](rich-chat-ui.md): two completed segments for the mode question, three for the expression/creative example. Do not replace it with text/glyph bars or invent a component API; omit only the stepper when unsupported. Never add a second decision or navigation callback.

## Shared visual and interaction schema

- One short question heading plus, if valuable, one sentence of scene-specific context.
- One `radio-group direction="col"` containing 2–7 mutually exclusive descriptive `radio` options (the `pose` stage may use up to 8 for four recommendations plus source-pose/helper choices; `hairDrape` may use up to 9 for six recommendations plus a reference fall, Choose for me and optional Custom). Each radio has a stable **lowercase snake_case option ID** (letters, digits and underscores, starting with a letter, at most 64 characters) and a label of at most 120 characters; the server rejects any other option shape. Use the catalog's `defaultOptionId` when supplied; otherwise the first option is the recommended, preselected default unless an explicit prior user answer indicates otherwise. For each label, use **Title** — short description. Include **Choose for me** at creative choices where useful. The generation-mode stage has exactly its three fixed catalog options, with no Choose for me or Custom.
- One primary button, visually and textually **Continue**, plus optional Show help secondary from next-actions-and-results.md; use `onClick={() => GenUI.issueNewTurn(...)}` to submit a stable, unambiguous selection string including stage and option ID. Never use a decorative/inert button or a button that merely repeats a question. Never make the user type "continue", "yes", option labels or any other answer.
- A conditional _optional_ `textarea` only for an `other_optional` choice, with `value`/`onChange` and explicit "Optional details" placeholder. Never make it required or disable Continue when empty. For catalog choices, a blank field resolves to the disclosed preset or Choose for me. For revision_change, blank Custom instead returns to concrete change presets without a child draft or paid work, as defined in next-actions-and-results.md. Do not use unsupported upload controls. Prefer multiple concrete presets so people do not need to type.
- At most one selectable question per turn, no giant form and no multi-step questionnaire all at once. Don't use badges, colorful boxes, or unrelated decorative widgets.

Reusable pattern (use the catalog's stage ID and write descriptions for the actual scene; do not reuse the sample subject text regardless of scene):

For pose choices, read `pose-recommendations.md`; build the options from the actual scene rather than copying a reusable pose menu. The following illustrates the interaction structure with an expression question:

```jsx
{@body const draftId = "<actual current draft ID>"}
{@body const menuId = "<actual unique menu ID>"}
{@body const [choice,setChoice] = DIL.useState("neutral")}
<box gap={3}>
  <text>Choose expression</text>
  <radio-group direction="col" value={choice} onChange={setChoice}>
    <radio value="neutral">**Neutral** — A relaxed, natural expression</radio>
    <radio value="reference_expression">**Reference expression** — Match the person photograph</radio>
    <radio value="gentle_smile">**Gentle smile** — A subtle, relaxed smile</radio>
    <radio value="choose_for_me">**Choose for me** — Best fit for the composition</radio>
  </radio-group>
  <button block onClick={() => GenUI.issueNewTurn("FLUX choice: stage=expression; option="+choice+"; draft="+draftId+"; menu="+menuId)}>Continue</button>
</box>
```

For a custom-details branch, add `{@body const [details,setDetails] = DIL.useState("")}` at the top level and a conditional `<textarea value={details} onChange={setDetails} placeholder="Optional details"/>` before Continue, without a required flag. In the button message append `; optional_details=` + `details.trim()` if supplied. Empty custom behavior must be documented in the choice label and implemented. For revision_change, append optional_details in the same way, but an empty value only navigates to concrete presets; it never requests an edit.

## Stage IDs, option IDs and confirmed answers

The stage catalog names every stage, its order, its conditions and its guidance; this reference fixes only how a stage is asked. Use the catalog's stage ID verbatim in the Continue message, whose parseable core is `FLUX choice: stage=<stageId>; option=<option_id>`; append `; draft=<actual draftId>; menu=<actual immutable menuId>` from the current saved draft and rendered menu, then optional custom details only if voluntarily entered. Replace both example ID placeholders before rendering; never send placeholders as IDs. Prefer `onClick` using the actual state variable. Provide a stable plain-language label next to the ID where helpful, but never rely on natural language alone to map an option.

Once the user continues, confirm the selected option with `compose_update({draftId, answers:{<stageId>:{id,label,details?,crop?}}})`, plus the fields the stage's answer adds in the `compose_update` input schema (such as whether the confirmed hairstyle leaves hair visible at shoulder length or longer, or the count of a group-count option). `details` records what the option resolves to: the full geometry of a pose or hair drape, the outfit's garments, the resolved recommendation behind Choose for me or a blank Custom, and any optional details the user typed. `crop` points an option at a region of an attached image (`from` is its `ref_image_*` tag from `referenceMap`, `bbox` is `[top,left,bottom,right]` on that image's 0–1000 grid), for example the scene person a target option names. The answer then states the server's `nextStage`.

Option IDs are examples, not a forced menu: operation `replace`, `add` (the only accepted IDs); pose `scene_pose`, `reference_pose`, conditional `uploaded_pose_<referenceKey>`, descriptive scene-derived IDs such as `curb_forward_rest` or `path_mid_stride`, `choose_for_me`, `other_optional` (see `pose-recommendations.md`); clothing `reference_outfit` (identity photo), `scene_outfit`, conditional `uploaded_outfit_<referenceKey>` for each user-supplied outfit reference, three concrete presets, `choose_for_me`, `other_optional`; hairstyle `reference_hair`, `loose_natural`, `half_up`, `choose_for_me`, `other_optional`; hairDrape scene-derived IDs such as `balanced_front_drape`, `front_back_asymmetric` or `shoulder_to_lap`, conditional `reference_fall`, `choose_for_me`, `other_optional` (see `hair-fall-recommendations.md`); expression `reference_expression`, `thoughtful_serene`, `gentle_smile`, `neutral`, `choose_for_me`; gaze `reference_gaze`, `toward_camera`, `slightly_off_camera`, `into_scene`, `choose_for_me`; accessories `none`, `scene_accessories`, `reference_accessories`, `suggested_accessory`, `choose_for_me`; framing `original_scene`, `subject_slightly_prominent`, `choose_for_me`. For target and placement, use IDs tied to clear visual descriptions of the actual scene, never fabricated subjects. A reference key with a hyphen becomes an underscore in an option ID.

## Automatic generation after the final choice

The catalog's final stage, `reviewAndGenerate`, is not a confirmation screen. Once the draft's `nextStage` is `reviewAndGenerate`, save the complete prompt, measured boxes and resolution, verify the draft and BFL connection, and follow PREP → PRODUCTS → GATE → SUBMIT in the main graph in the same turn. Resolve every required product reference before any paid submission; only then use the authorized single/group submission tool. Provide a concise submission summary without waiting for a reply. Do not render a mandatory Generate/Approve button or ask whether to start. The composition request plus completed choices requests one paid BFL job by default, or the explicit group count; a clear image-change request requests one fresh version unless a new count is supplied. Honor an explicit hold or draft-only request. Settings-only updates, uploads, resumes and viewing results alone do not request a job.

In walk-through modes, every creative stage retains the same radio-group + Continue UI and one-question-per-turn contract. Surprise me delegates creative stages to the assistant: save concrete answers in catalog order without showing those questions. The final Continue saves that answer and, when all requirements are met, proceeds directly to generation; a Surprise me Continue executes the batched tool sequence in generation-rules.md rather than ending with a plan or generic failure; it does not add a confirmation stage. Never skip a genuinely missing choice or requested reference. Follow the main skill's preflight, stable request ID, history check and automatic polling rules. Never submit twice for a duplicate Continue, uncertain tool response or repeated old callback.

Only Studio's connected `compose_generate`, `compose_generate_group` and `compose_repeat` may submit paid jobs. Never route to GPT Image, `image_gen` or another provider. Older `FLUX_STUDIO_GENERATE_V1` callbacks remain valid for compatibility: preflight the named draft and reuse any matching request, without introducing another approval step. Do not create new Generate-button callbacks during normal automatic flow. Explicitly paid submit_held and continue_group actions follow their narrowly scoped guards in next-actions-and-results.md; concrete revision_change selections follow its separate disclosed revision contract.

Grounding remains backend-managed `grounding:false` and requires no extra verification. Runtime tool approvals remain controlled by the host; these instructions remove conversational confirmation only.

## Upload and accessibility exception

User-provided scene, person and optional reference files use native chat attachment; automatically discovered exact-product images use the verified URL attachment flow in [product-references.md](product-references.md). For local file uploads, DIL cannot open the upload file picker. Ask for those actual files in one request at a time, and offer no fake upload button. Every other interaction is fully selectable. Keyboard navigation remains supported by the underlying radio-group and button UI.

## Hair-fall choices

At `hairDrape`, read hair-fall-recommendations.md and generate a shortlist from the selected pose, hairstyle, length, outfit and visible scene. Aim for six genuinely different feasible drapes; use fewer only when the scene, hairstyle or length genuinely prevents six distinct options, and briefly explain the constraint. Renamed or mirrored one-shoulder options are not a varied shortlist. Keep the normal one-question radio-group + Continue pattern and nine-option maximum: six recommendations, an optional distinct source/reference fall, Choose for me and optional Custom. Do not change hairstyle, length, pose or clothing through a hair-fall option. Keep sides unambiguous using frame-left/frame-right and persist the chosen route and endpoints, not only its label.

## Group count

Ask the optional `groupCount` stage only if the user requested several images without a number. Offer numeric choices such as 2, 4, 6, 8 and 10, plus optional Custom. Continue selects the visible count, which the confirmed answer records as its `count`; do not include Choose for me for a billable quantity. A blank Custom uses the numeric fallback stated in its label. Validate whole-number counts from 1 to 50 and never clamp. Preserve an already explicit count. This resolves quantity and does not add a final confirmation. See `group-generation.md`.

## Generation-mode selection

Use generation-rules.md’s saved-state mode guard. Present generationMode only when the current draft genuinely needs it; save a valid pending selection once, or retain a saved mode and advance without asking again. Use exactly its fixed `options`, in their published order, and preselect its `defaultOptionId`. Save the complete selected option once under `answers.generationMode` (Surprise me may include it in the complete-plan batch); only IDs `surprise_me`, `walk_through` and `walk_through_and_verify` are accepted. Show the verification option's paid-attempt limit in the visible description before Continue. Only selecting Walk through and verify authorizes at most five additional paid corrections for the whole composition request, not a fresh budget per child or group member. Follow generation-rules.md’s mode guard and execution sequence; a saved mode or valid recovered selection is never presented as another mode question. After the mode save, dispatch immediately: Surprise me executes delegated preparation; either walk-through mode saves explicit preferences and presents its next genuine question, or prepares/submits if complete. No mode-acknowledgment or unsubmitted-status final reply.

The rendering below illustrates the shared structure. Before rendering, replace every example label, description and initial selected value with the current catalog's exact labels, descriptions and `defaultOptionId` (or the user's already explicit mode). Keep the published order and paid-limit disclosure. The example copy is not a substitute for reading the catalog:

```jsx
{@body const draftId = "<actual current draft ID>"}
{@body const menuId = "<actual unique menu ID>"}
{@body const [choice,setChoice] = DIL.useState("walk_through")}
<box gap={3}>
  <text>How would you like to generate your composition?</text>
  <radio-group direction="col" value={choice} onChange={setChoice}>
    <radio value="surprise_me">**Surprise me** — I choose the creative answers for you from your photos and preferences, then generate one image. No automatic paid retries.</radio>
    <radio value="walk_through">**Walk through** — Choose the creative details step by step, then generate one image. No automatic paid retries.</radio>
    <radio value="walk_through_and_verify">**Walk through and verify** — Choose the creative details step by step. I inspect the result and automatically correct it until it looks good and fits the prompt, with up to 5 additional paid attempts. Each attempt can incur a BFL charge.</radio>
  </radio-group>
  <button block onClick={() => GenUI.issueNewTurn("FLUX choice: stage=generationMode; option="+choice+"; draft="+draftId+"; menu="+menuId)}>Continue</button>
</box>
```

## Route callbacks through saved state

Every FLUX choice/action/ui callback and voluntary text/voice answer stays in the active Studio conversation scope. Reload this skill if needed before routing a later turn; apply the main skill's session/provider lock and recover its pending context. A missing or stale menu needs a current Studio clarification, never ChatGPT image generation.

A visible default does not save an answer. Continue is the user action; it selects the displayed stage within its original operation. It retains an existing active composition request through subsequent preparation/submission; it neither releases a hold nor requests another output. On receipt, validate the immutable menu mapping and bound draft context as specified in [presentation-contract.md](presentation-contract.md), then read the current draft with compose_draft_state (compose_read only for required reference pixels) and validate the named stage and original option meaning, and save the resolved answer. The callback text is not backend state or a direct tool invocation.

If a callback names a different draft, resolve that saved draft only when the conversation still targets it; otherwise present a single selectable draft clarification. If its stage has already been answered identically, resume the saved nextStage or existing job. If the stage is stale or no longer applicable, explain that the choices changed and render the current decision rather than rewriting earlier answers. Only an explicit request to change an earlier choice permits that change. Duplicate Continue cannot authorize a second paid output, reset verification budget or bypass preflight.

For a version or deletion-target clarification, use the same radio-group + Continue pattern with opaque selection IDs mapped to actual returned draft/request IDs. Resolve the selected entry through saved-work tools before acting. Do not put full prompts, image data or secrets in callback messages. Selecting an item to view never grants deletion or paid-generation intent.

If intelligent UI is unavailable in the current host, retain the draft and state the limitation. Voluntary text or voice can still express a choice; do not display inert JSX as a working form. The native file attachment picker remains the upload path.

For non-catalog product, capacity or version clarifications, use the exact `FLUX action` payload and allowed kinds in [presentation-contract.md](presentation-contract.md), never a fabricated backend stage. For catalog choices retain `FLUX choice`.

When the user asks for another shortlist at the same stage, create a new menu ID and retire the previous menu; never interpret its Choose for me or Custom option against the new shortlist. If its mapping is unavailable after resume, render a fresh current menu instead of guessing. Legacy choice callbacks without a recoverable menu/context mapping require a fresh menu; they cannot save an answer or authorize fresh paid work. Already consumed callbacks resume their recorded saved state or existing job, then dispatch remaining work under the main continuation contract without repeating the consumed mutation or creating another output.
