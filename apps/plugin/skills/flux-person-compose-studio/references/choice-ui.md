# Consistent selectable choice UI — contract v2

Use this exact structure for **every creative decision** (operation, target, placement, pose, clothing, hairstyle, hair drape, expression, gaze, accessories, framing, conditional refinements and follow-up changes). One question per assistant turn. Never render an unclickable list of options or ask users to type a phrase or number to proceed.

## Shared visual and interaction schema

- One short question heading plus, if valuable, one sentence of scene-specific context.
- One `radio-group direction="col"` containing 2–7 mutually exclusive descriptive `radio` options (the pose stage may use up to 8 for four recommendations plus source-pose/helper choices; hair_drape may use up to 9 for six recommendations plus a reference fall, Choose for me and optional Custom). Each radio has a stable **lowercase snake_case option ID**. First option is the recommended, preselected default unless an explicit prior user answer indicates otherwise. For each label, use **Title** — short description. Include **Choose for me** at any choice that is not self-evident.
- One primary button, visually and textually **Continue**; use `onClick={() => GenUI.issueNewTurn(...)}` to submit a stable, unambiguous selection string including stage and option ID. Never use a decorative/inert button or a button that merely repeats a question. Never make the user type "continue", "yes", option labels or any other answer.
- A conditional _optional_ `textarea` only for an `other_optional` choice, with `value`/`onChange` and explicit "Optional details" placeholder. Never make it required or disable Continue when empty; if blank, resolve to "choose for me" or the closest named preset. Do not use unsupported upload controls. Prefer multiple concrete presets so people do not need to type.
- At most one selectable question per turn, no giant form and no multi-step questionnaire all at once. Don't use badges, colorful boxes, or unrelated decorative widgets.

Reusable pattern (adapt stage names and descriptions; do not reuse the sample subject text regardless of scene):

For pose choices, read `references/pose-recommendations.md`; build the options from the actual scene rather than copying a reusable pose menu. The following illustrates the interaction structure with an expression question:

```jsx
{@body const [choice,setChoice] = DIL.useState("neutral")}
<box gap={3}>
  <radio-group direction="col" value={choice} onChange={setChoice}>
    <radio value="neutral">**Neutral** — A relaxed, natural expression</radio>
    <radio value="reference_expression">**Reference expression** — Match the person photograph</radio>
    <radio value="gentle_smile">**Gentle smile** — A subtle, relaxed smile</radio>
    <radio value="choose_for_me">**Choose for me** — Best fit for the composition</radio>
  </radio-group>
  <button block onClick={() => GenUI.issueNewTurn("FLUX choice: stage=expression; option="+choice)}>Continue</button>
</box>
```

For a custom-details branch, add `{@body const [details,setDetails] = DIL.useState("")}` at the top level and a conditional `<textarea value={details} onChange={setDetails} placeholder="Optional details"/>` before Continue, without a required flag. In the button message append `; optional_details=` + `details.trim()` if supplied. Empty custom fallback must be documented in the choice label and implemented.

## Stable stages and option-ID convention

Keep stage names exactly `operation`, `target` or `placement`, `pose`, `clothing`, `hairstyle`, conditional `hair_drape`, `expression`, `gaze`, `accessories`, `framing`, optional `lighting`, conditional `bulk_count`, `review_and_generate`, and edit-specific stage IDs. Store `choices.workflow.schemaVersion=2`, `choices.workflow.confirmed[stage]={id,label,details?}` and `choices.workflow.nextStage`. The Continue message has a consistent parseable core: `FLUX choice: stage=<stage>; option=<option_id>`; optional custom details appended as free text only if voluntarily entered. Prefer `onClick` using the actual state variable. Provide a stable plain-language label next to the ID where helpful, but never rely on natural language alone to map an option.

Stage examples, not a forced menu: operation `replace`, `add`; pose `scene_pose`, `reference_pose`, conditional `uploaded_pose_<referenceKey>`, descriptive scene-derived IDs such as `curb_forward_rest` or `path_mid_stride`, `choose_for_me`, `other_optional` (see `references/pose-recommendations.md`); clothing `reference_outfit` (identity photo), `scene_outfit`, conditional `uploaded_outfit_<referenceKey>` for each user-supplied outfit reference, three concrete presets, `choose_for_me`, `other_optional`; hairstyle `reference_hair`, `loose_natural`, `half_up`, `choose_for_me`, `other_optional`; hair_drape scene-derived IDs such as `balanced_front_drape`, `front_back_asymmetric` or `shoulder_to_lap`, conditional `reference_fall`, `choose_for_me`, `other_optional` (see `references/hair-fall-recommendations.md`; preserve saved meanings of legacy IDs rather than remapping them); expression `reference_expression`, `thoughtful_serene`, `gentle_smile`, `neutral`, `choose_for_me`; gaze `reference_gaze`, `toward_camera`, `slightly_off_camera`, `into_scene`, `choose_for_me`; accessories `none`, `scene_accessories`, `reference_accessories`, `suggested_accessory`, `choose_for_me`; framing `original_scene`, `subject_slightly_prominent`, `choose_for_me`. For target/placement, use IDs tied to clear visual descriptions and the actual scene, never fabricated subjects.

## Automatic generation after the final choice

Keep `review_and_generate` as the saved internal stage ID for compatibility. It is not a confirmation screen. After the last required choice, save the complete prompt, merged choices, measured boxes and resolution, verify the draft and BFL connection, and call Studio `compose_generate` once for one image, or use the main skill's `compose_generate_bulk` loop for the user-specified count, in the same turn. Provide a concise submission summary without waiting for a reply. Do not render a mandatory Generate/Approve button or ask whether to start. The composition request plus completed choices requests one paid BFL job by default, or the explicit bulk count; a clear image-change request requests one fresh version unless a new count is supplied. Honor an explicit hold or draft-only request. Settings-only updates, uploads, resumes and viewing results alone do not request a job.

Every creative stage retains the same radio-group + Continue UI and one-question-per-turn contract. The final Continue saves that answer and, when all requirements are met, proceeds directly to generation; it does not add a confirmation stage. Never skip a genuinely missing choice or requested reference. Follow the main skill's preflight, stable request ID, history check and automatic polling rules. Never submit twice for a duplicate Continue, uncertain tool response or repeated old callback.

Only Studio's connected `compose_generate` and `compose_generate_bulk` may submit paid jobs. Never route to GPT Image, `image_gen` or another provider. Older `FLUX_STUDIO_GENERATE_V1` callbacks remain valid for compatibility: preflight the named draft and reuse any matching request, without introducing another approval step. Do not create new Generate-button callbacks.

Grounding remains backend-managed `grounding:false` and requires no extra verification. Runtime tool approvals remain controlled by the host; these instructions remove conversational confirmation only.

## Upload and accessibility exception

The scene, person and any optional reference images requested by the user require native chat attachment rather than radio selection; DIL cannot open the upload file picker. Ask for those actual files in one request at a time, and offer no fake upload button. Every other interaction is fully selectable. Keyboard navigation remains supported by the underlying radio-group and button UI.

## Hair-fall choices

At hair_drape, read references/hair-fall-recommendations.md and generate a shortlist from the selected pose, hairstyle, length, outfit and visible scene. Aim for six genuinely different feasible drapes; use fewer only when the scene, hairstyle or length genuinely prevents six distinct options, and briefly explain the constraint. Renamed or mirrored one-shoulder options are not a varied shortlist. Keep the normal one-question radio-group + Continue pattern and nine-option maximum: six recommendations, an optional distinct source/reference fall, Choose for me and optional Custom. Do not change hairstyle, length, pose or clothing through a hair-fall option. Keep sides unambiguous using frame-left/frame-right and persist the chosen route and endpoints, not only its label.

## Bulk count

Use `bulk_count` only if the user requested bulk without a number. Offer numeric choices such as 2, 4, 6, 8 and 10, plus optional Custom. Continue selects the visible count; do not include Choose for me for a billable quantity. A blank Custom uses the numeric fallback stated in its label. Validate whole-number counts from 1 to 50 and never clamp. Preserve an already explicit count. This resolves quantity and does not add a final confirmation. See `bulk-generation.md`.

<!-- throwaway browser-test run: plugin-only change -->
