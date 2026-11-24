# Rich composition shell: stepper and photo upload cards

Read with [presentation-contract.md](presentation-contract.md) before composition responses. This reference adds a display shell to the existing graph; it does not define backend stages, new tool arguments, a second questionnaire or generation authorization.

## Composition stepper

Use five fixed display phases in this order: **Photos · Mode · Details · Generate · Result**. Render a compact stepper at the top of the existing outer `<box gap={3}>`, before its current heading, using the already used `<box>` and `<text>` primitives. Mark completed labels with `(done)`, bold the current phase, and leave upcoming labels plain. A second short text line names the current task, for example **Details · Choose pose**. Let the line wrap on mobile; do not invent an unsupported `<stepper>` component, fixed pixel width or a horizontally scrolling control.

Stepper labels are display-only: no clicks, backward navigation, hidden callbacks or mandatory Continue on an informational phase. Catalog choice menus remain the only creative stage controls; contextual help/recovery/result buttons follow next-actions-and-results.md and cannot alter saved stages by themselves. Derive progress from verified saved images/answers, the backend's nextStage and actual generation/inspection results; never persist a guessed phase or use it to decide which backend stage is valid.

| Actual state | Current phase and completed phases |
| --- | --- |
| Scene/person required or a required upload failed | Photos current. No later phase done. Distinguish received from saved. |
| Both required images verified; generationMode still missing | Photos done; Mode current. |
| Confirmed mode; an applicable creative decision or requested optional count/lighting remains | Photos and Mode done; Details current, with the actual question name. Optional missing billable count is still Details even when nextStage is reviewAndGenerate. |
| All needed answers saved; preparing caption/layout or researching/attaching product references | Details current. Product research and draft validation are work within Details, not a completed generation. |
| Paid submission confirmed, or existing job actually Pending/Reasoning/Generating | Photos, Mode, Details done; Generate current. Never enter this phase merely because a button was clicked or the prompt was saved. |
| Actual Ready output; pixel inspection underway | Photos, Mode, Details, Generate done; Result current with **Checking composition**. |
| Inspected Ready output delivered | All five phases done. Existing observed-quality summary remains visible. Completion is delivery, not a guarantee of perfect quality. |
| Ready but pixels unavailable | First four phases done; Result marked **unverified**, not done. Deliver the private link and stop automatic corrections. |
| Submission failed or outcome unknown | Generate marked **failed** or **uncertain**; Result **unavailable**. Keep IDs and stop as required by the graph. Do not turn unknown into a confirmed failure or completion. |
| Group with mixed states | Use actual group status/counts: active → Generate current; settled Ready/Partial → Result current during inspection; Failed/Needs attention/Empty/Deleted → the corresponding stopped/outcome state, never all-done. A partial delivery explicitly retains failed/uncertain counts. |

A deliberate hold or stop annotates the current phase with **paused**; it does not complete it or request a job. If insufficient saved context exists, omit the stepper rather than inventing progress. Omit it for connection-only errors, gallery/deletion management and unrelated informational questions. Do not repeat it in every short polling/search update: show it on the initial phase screen and on meaningful phase changes, then use the existing one-sentence progress updates.

For a child revision use **New version** above the same shell; retain only phases justified by the child's saved state. Inherited verified photos/mode may be shown done. Preparation and changed decisions stay Details until saved. For automatic corrections use **Correction {ordinal} of {authorized limit}** instead; follow the existing shared budget. Never label the parent image as newly generated or reset the correction counter because the stepper restarted.

## Photo upload cards

On required-photo screens show one photo section with two clearly separated nested `<box gap={1}>` slots, in scene-then-person order. Each has a bold role label, one status line and one short purpose sentence. Only the currently required photo requests selection. Showing both slots is an overview, not two simultaneous upload questions.

- **Scene photo**: “The setting and framing for your composition.”
- **Person photo**: “The person whose appearance you want to use.”
- Status vocabulary: **Needed**, **Next**, **Received — not yet saved**, **Saving**, **Saved**, **Upload failed**. Use **Saved — replacement failed** when an earlier verified photo remains usable after a failed replacement.
- For a saved slot, show actual stored format and dimensions when available. Show the original filename only when the host actually supplies it. Never manufacture thumbnail URLs or expose signed/private asset URLs; a visual thumbnail is not required for a useful file card.
- Below the slots show exactly one instruction: **Use ChatGPT’s attachment button to choose your {scene/person} photo.** Use a camera/library option only if the host actually offers it. Add a compact help line: **At least 256 × 256 pixels · up to 16 MP · up to 9 MiB per photo.** Supported format details are available from the existing attachment rules; do not incorrectly restrict HEIC or other accepted photos.
- Do not put a GenUI Upload button, dummy dropzone, disabled Browse button or Continue under a missing file. This existing GenUI flow has no documented callback that opens the native picker. The real file control is ChatGPT’s attachment picker. `GenUI.issueNewTurn` cannot select a file, and an invented file ID is never acceptable.
- A selected file is Received until compose_attach_image and compose_read verify storage. Then update the card and move automatically to the next actual stage. If both photos are already supplied with clear roles, save/verify them in order without asking for another upload. An ambiguous role uses one `photo_role` clarification with an immutable mapping to the actual host files, as defined in presentation-contract.md, not a guessed assignment.
- On failure keep any valid saved photo, put the actual actionable reason beneath the affected slot, and request only the necessary correction. Missing host binding or unchanged transport errors do not mean the user should upload the same photo again. Use the existing typed-error rule and stop when configuration must be fixed.

Optional references appear only when requested or acquired under the exact-product rule. Use a compact **Reference: {purpose} — Saved** row after verification, not extra empty required slots. Do not expand the two-card overview into an eight-slot upload checklist or add a blanket reference stage. Source links for web products retain their existing attribution layout.

## Canonical composition shells

These are live GenUI layout examples, not source listings to show the user. Substitute actual state and translate copy consistently. Preserve all mandatory paid disclosures and actual choice content from the other references.

Scene-upload screen, when neither photo is saved:

```jsx
{@body const menuId = "<actual immutable upload-help menu ID>"}
<box gap={3}>
  <box gap={1}>
    <text>**Photos** · Mode · Details · Generate · Result</text>
    <text>Photos · Add scene photo</text>
  </box>
  <text>Add your scene photo</text>
  <box gap={1}>
    <text>**Scene photo**</text>
    <text>Needed · The setting and framing for your composition.</text>
  </box>
  <box gap={1}>
    <text>**Person photo**</text>
    <text>Next · The person whose appearance you want to use.</text>
  </box>
  <text>Use ChatGPT’s attachment button to choose your scene photo.</text>
  <text>At least 256 × 256 pixels · up to 16 MP · up to 9 MiB per photo.</text>
  <button block onClick={() => GenUI.issueNewTurn("FLUX ui: action=upload_help; menu="+menuId)}>Photo upload help</button>
</box>
```

On the person-upload screen, mark Photos current, show the verified scene slot as Saved with actual metadata, mark Person Needed, change the heading/instruction to person, and retain the same hierarchy. Never copy the example’s Needed state over a saved scene.

For a creative decision, prepend only the stepper box to the canonical heading/radios/Continue in [choice-ui.md](choice-ui.md):

```jsx
<box gap={1}>
  <text>Photos (done) · Mode (done) · **Details** · Generate · Result</text>
  <text>Details · Choose pose</text>
</box>
```

This example is a fragment inside the one existing choice shell, not a second card or an instruction to repeat the pose question. Keep immutable menu IDs and all callback validation unchanged. Do not use the Details example on a mode question, an upload, an error or a saved result.

## Host boundary

The documented window.openai.uploadFile/selectFiles APIs belong to embedded MCP App views; they are not automatically callable from DIL/GenUI issueNewTurn buttons. Contextual Photo upload help buttons may explain the real picker; they never pretend to open it. This skill update does not create such a view, a server upload endpoint or a file-picker extension. Use the supported native attachment flow here. If GenUI is unavailable, fall back to the current question plus a plain-text phase/slot summary without claiming interactive cards exist.
