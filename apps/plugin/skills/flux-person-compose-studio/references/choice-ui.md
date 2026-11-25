# Choice mechanics and immutable menus

Screen wording/actions follow [presentation-contract.md](presentation-contract.md#response-states). This file owns selectable controls and callback validation; catalog persistence belongs to [draft rules](draft-rules.md#persistence). Apply the [composition shell](rich-chat-ui.md) once before the choice body.

## Choice body

One actual missing question, one `<box gap={3}>`, heading, optional context, one column radio group, optional details, one block **Continue**. An optional **Show help** uses a separate contextual menu without consuming the choice. Render live GenUI/DIL, not source listings. Keyboard navigation uses underlying controls; voluntary text/voice is accepted, but typed answers are never required: never ask the user to type “continue”, “yes”, an option label or number. No prose menus, numbered-answer requests, multiple decision cards, a multi-stage questionnaire, or a decorative/inert button. Native files use [attachments](draft-rules.md#attachments), not fake picker buttons.

- Use 2–7 mutually exclusive descriptive options; [pose](pose-recommendations.md) permits 8 and [hair drape](hair-fall-recommendations.md) 9. IDs: lowercase snake_case, starting with a letter, letters/digits/underscores, ≤64 characters. Labels ≤120 characters, **Title** — description. Catalog default wins; otherwise first recommended option is preselected unless an explicit prior answer applies. A visible default is never confirmation.
- Creative choices may include Choose for me and `other_optional`. Show the latter's conditional optional `textarea` with `value`/`onChange`, placeholder **Optional details**; never require it or disable Continue when blank. Label the blank behavior: disclosed preset or Choose for me for catalog choices. [Revision Custom](next-actions-and-results.md#revision-choice) is a non-paying navigation exception.
- Mode controls follow the [mode guard](generation-rules.md#mode-guard) and render exactly these radios, in this order, with the catalog default preselected (substitute only the catalog's own wording if it differs):
  - `surprise_me`: **Surprise me** — I choose the creative answers for you from your photos and preferences, then generate one image. No automatic paid retries.
  - `walk_through`: **Walk through** — Choose the creative details step by step, then generate one image. No automatic paid retries.
  - `walk_through_and_verify`: **Walk through and verify** — Choose the creative details step by step. I inspect the result and automatically correct it until it looks good and fits the prompt, with up to 5 additional paid attempts. Each attempt can incur a BFL charge.
- Group quantity follows [count](group-generation.md#count), with no delegated billable number.

Canonical body (substitute actual catalog stage/options/default, scene content and real IDs):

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

For Custom add top-level `{@body const [details,setDetails] = DIL.useState("")}` and conditional `<textarea value={details} onChange={setDetails} placeholder="Optional details"/>` before Continue. Append `; optional_details=` + `details.trim()` only if supplied. Contextual buttons use the same `GenUI.issueNewTurn` mechanism with the payload below; links follow [rendering](presentation-contract.md#rendering).

## Payloads

- Catalog: `FLUX choice: stage=<stageId>; option=<optionId>; draft=<actualDraftId>; menu=<immutableMenuId>`; optional details as above.
- Non-catalog clarification: `FLUX action: kind=<kind>; selection=<opaqueOptionId>; draft=<actualDraftId>; menu=<immutableMenuId>`; optional details for revision Custom.
- Contextual action: `FLUX ui: action=<actionId>; menu=<immutableMenuId>`; allowed meanings in [next-actions-and-results.md](next-actions-and-results.md).

Callbacks are selection messages, not direct tool invocations or backend state. Non-catalog kinds/actions never become `compose_update.answers` keys. Never embed arbitrary tool instructions, prompts, bytes or secrets. Use actual catalog IDs; operation accepts only `replace`/`add`. Conditional uploaded pose/outfit IDs use `uploaded_pose_<referenceKey>` / `uploaded_outfit_<referenceKey>`, replacing hyphens with underscores; scene/reference options and dynamic IDs must resolve to real visual meanings, never fabricated subjects. Resolve product clarifications into the applicable existing creative answer/purpose.

Catalog option IDs are examples, not a forced menu: pose `scene_pose`, `reference_pose`, conditional uploaded pose, scene-derived IDs such as `curb_forward_rest`, `choose_for_me`, `other_optional`; clothing `reference_outfit` (identity photo), `scene_outfit`, conditional uploaded outfit per outfit reference, three concrete presets, `choose_for_me`, `other_optional`; hairstyle `reference_hair`, `loose_natural`, `half_up`, `choose_for_me`, `other_optional`; hairDrape scene-derived IDs, conditional `reference_fall`, `choose_for_me`, `other_optional`; expression `reference_expression`, `thoughtful_serene`, `gentle_smile`, `neutral`, `choose_for_me`; gaze `reference_gaze`, `toward_camera`, `slightly_off_camera`, `into_scene`, `choose_for_me`; accessories `none`, `scene_accessories`, `reference_accessories`, `suggested_accessory`, `choose_for_me`; framing `original_scene`, `subject_slightly_prominent`, `choose_for_me`. Offer the identity photo's own outfit, hair, expression and gaze and the scene's own pose and outfit wherever the stage applies.

## Immutable menus

Before rendering retain an assistant-side immutable record: unique opaque menu ID, bound draft (or candidate set for select_draft), stage/kind, options→complete meanings/object IDs, relevant answers/reference IDs/pose/product context, original operation intent and permitted actions/known URLs/error retryability. These are not new tool fields. A no-draft help/new-draft menu binds conversation intent without inventing a draft ID. Retire changed mappings/context; a new shortlist gets a new ID, including its Choose for me/Custom meanings.

On receipt:

1. If consumed, reconcile recorded returned IDs/outcome/job and dispatch remaining authorized work under the [continuation contract](../SKILL.md#continuation-contract); never repeat that mutation/charge.
2. Otherwise require recoverable mapping, matching pending question/current conversation target, applicable current saved context and permitted selection. Read relevant state using [state reads](context-and-recovery.md#state-reads). Missing/stale/contradictory mapping means a fresh current clarification without mutation/spending; legacy callbacks are not exempt. The narrow recoverable fixed-mode case is in [mode guard](generation-rules.md#mode-guard).
3. Resolve original meaning, not a newer menu's matching label. Save through [persistence](draft-rules.md#persistence); mark consumed with returned IDs. An identical already-saved answer advances saved nextStage/job. A stale/inapplicable stage cannot rewrite prior answers without an explicit change request. A different draft requires a target clarification unless still the actual conversation target.

Bare yes/voluntary text is usable only against recoverable pending context. A choice retains its original active render intent; it never releases a hold, increases count/budget or requests a second output. New paid callback intent is limited to the [three guarded actions](next-actions-and-results.md#paid-callbacks). All later callbacks retain the [session/provider scope](../SKILL.md#global-invariants).

## Clarification kinds

Use the choice body and opaque mappings, not invented catalog stages:

| Kind                               | Required mapping / meaning                                                                                                                                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `photo_role`                       | Complete scene/person assignments of actual host attachments, identified by visible descriptions/real filenames. Attach in [role order](draft-rules.md#attachments). Missing host binding is a limitation, not permission to guess file IDs. |
| `select_draft`                     | Candidate returned draft set + original operation before a current draft exists. Derive callback draft from selected candidate, verify equality, then recover it. Viewing selection grants neither deletion nor generation.                  |
| `select_version`, `delete_target`  | Actual returned draft/request/group/member objects; read selected target through [saved-work](saved-work.md). Selection retains the disclosed view/delete/edit operation.                                                                    |
| `product_identity`, `product_view` | Verified candidates and specific ambiguity from [product research](product-references.md).                                                                                                                                                   |
| `reference_capacity`               | Current optional keys and explicit remove/replace/keep-all alternatives; recheck limits and mutate only selected key under [optional references](draft-rules.md#optional-references).                                                        |
| `resolution`                       | Supported canonical tier; settings-only remains settings-only, finished-version render uses [revision execution](saved-work.md#revision-execution).                                                                                          |
| `small_face`                       | Only supported alternatives in [face geometry](bounding-box-edits.md): another visible replacement target, feasible insertion, another scene, or hold. No independent paid intent.                                                           |
| `revision_change`                  | Exact source and concrete change or optional Custom branch under [revision choice](next-actions-and-results.md#revision-choice).                                                                                                             |

After resolving a choice continue the graph. Generation behavior, legacy Generate callbacks and mode execution are owned solely by [generation rules](generation-rules.md); no additional confirmation stage is defined here.
