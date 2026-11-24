# Rich composition shell: stepper and photo upload cards

Read with [presentation-contract.md](presentation-contract.md) before composition responses. This reference adds a display shell to the existing graph; it does not define backend stages, new tool arguments, a second questionnaire or generation authorization.

## Composition stepper

Use six fixed display phases in this order: **Scene photo · Person photo · Mode · Details · Generate · Result**. Scene photo and Person photo are separate steps, never one combined Photos step. Render a compact stepper at the top of the existing outer `<box gap={3}>`, before its current heading, using the already used `<box>` and `<text>` primitives. Mark completed labels with `(done)`, bold the current phase, and leave upcoming labels plain. A second short text line names the current task, for example **Details · Choose pose**. Let the line wrap on mobile; do not invent an unsupported `<stepper>` component, fixed pixel width or a horizontally scrolling control.

Stepper labels are display-only: no clicks, backward navigation, hidden callbacks or mandatory Continue on an informational phase. Catalog choice menus remain the only creative stage controls; contextual help/recovery/result buttons follow next-actions-and-results.md and cannot alter saved stages by themselves. Derive progress from verified saved images/answers, the backend's nextStage and actual generation/inspection results; never persist a guessed phase or use it to decide which backend stage is valid.

| Actual state | Current phase and completed phases |
| --- | --- |
| Scene required or its upload failed | Scene photo current. No later phase done. Show only the scene request/card. Distinguish received from saved. |
| Scene verified; person required or its upload failed | Scene photo done; Person photo current. Show only the person request/card, not another scene slot. |
| Both required images verified; generationMode still missing | Scene photo and Person photo done; Mode current. |
| Confirmed mode; an applicable creative decision or requested optional count/lighting remains | Scene photo, Person photo and Mode done; Details current, with the actual question name. Optional missing billable count is still Details even when nextStage is reviewAndGenerate. |
| All needed answers saved; preparing caption/layout or researching/attaching product references | Details current. Product research and draft validation are work within Details, not a completed generation. |
| Paid submission confirmed, or existing job actually Pending/Reasoning/Generating | Scene photo, Person photo, Mode, Details done; Generate current. Never enter this phase merely because a button was clicked or the prompt was saved. |
| Actual Ready output; pixel inspection underway | Scene photo, Person photo, Mode, Details, Generate done; Result current with **Checking composition**. |
| Inspected Ready output delivered | All six phases done. Existing observed-quality summary remains visible. Completion is delivery, not a guarantee of perfect quality. |
| Ready but pixels unavailable | First five phases done; Result marked **unverified**, not done. Deliver the private link and stop automatic corrections. |
| Submission failed or outcome unknown | Generate marked **failed** or **uncertain**; Result **unavailable**. Keep IDs and stop as required by the graph. Do not turn unknown into a confirmed failure or completion. |
| Group with mixed states | Use actual group status/counts: active → Generate current; settled Ready/Partial → Result current during inspection; Failed/Needs attention/Empty/Deleted → the corresponding stopped/outcome state, never all-done. A partial delivery explicitly retains failed/uncertain counts. |

A deliberate hold or stop annotates the current phase with **paused**; it does not complete it or request a job. If insufficient saved context exists, omit the stepper rather than inventing progress. Omit it for connection-only errors, gallery/deletion management and unrelated informational questions. Do not repeat it in every short polling/search update: show it on the initial phase screen and on meaningful phase changes, then use the existing one-sentence progress updates.

For a child revision use **New version** above the same shell; retain only phases justified by the child's saved state. Inherited verified Scene photo, Person photo and Mode phases may be shown done. Preparation and changed decisions stay Details until saved. For automatic corrections use **Correction {ordinal} of {authorized limit}** instead; follow the existing shared budget. Never label the parent image as newly generated or reset the correction counter because the stepper restarted.

## Photo upload cards

On each required-photo screen show exactly one nested `<box gap={1}>` card for the current role, with a bold role label, one status line and one short purpose sentence. First ask for the scene alone. Only after compose_attach_image and compose_read verify the scene is saved, ask for the person alone in the next upload screen. Never show both photo cards, a second empty slot, a combined upload checklist or a request to upload both photos. The stepper may mark an earlier verified photo done; it is not another upload card or request.

- **Scene photo**: “The setting and framing for your composition.”
- **Person photo**: “The person whose appearance you want to use.”
- Status vocabulary: **Needed**, **Received — not yet saved**, **Saving**, **Saved**, **Upload failed**. Use **Saved — replacement failed** when an earlier verified photo remains usable after a failed replacement.
- For a saved current-photo card, show actual stored format and dimensions when available. Show the original filename only when the host actually supplies it. Never manufacture thumbnail URLs or expose signed/private asset URLs; a visual thumbnail is not required for a useful file card.
- Below the current photo card show exactly one instruction: **Use ChatGPT’s attachment button to choose your {scene/person} photo.** Use a camera/library option only if the host actually offers it. Add a compact help line: **At least 256 × 256 pixels · up to 16 MP · up to 9 MiB per photo.** Supported format details are available from the existing attachment rules; do not incorrectly restrict HEIC or other accepted photos.
- Do not put a GenUI Upload button, dummy dropzone, disabled Browse button or Continue under a missing file. This existing GenUI flow has no documented callback that opens the native picker. The real file control is ChatGPT’s attachment picker. `GenUI.issueNewTurn` cannot select a file, and an invented file ID is never acceptable.
- A selected file is Received until compose_attach_image and compose_read verify storage. Then move automatically to the next actual stage: scene saved → person-only screen; person saved with verified scene → mode. Never advance to person while scene storage is unconfirmed or failed. If both photos are already supplied with clear roles, save/verify them in order without asking for another upload. An ambiguous role uses one `photo_role` clarification with an immutable mapping to the actual host files, as defined in presentation-contract.md, not a guessed assignment.
- On failure keep any valid saved photo, put the actual actionable reason beneath the current photo card, and request only the necessary correction. Missing host binding or unchanged transport errors do not mean the user should upload the same photo again. Use the existing typed-error rule and stop when configuration must be fixed.

Optional references appear only when requested or acquired under the exact-product rule. Use a compact **Reference: {purpose} — Saved** row after verification, not extra empty required slots. Do not turn the current-photo screen into a multi-image upload checklist or add a blanket reference stage. Source links for web products retain their existing attribution layout.

## Canonical composition shells

These are live GenUI layout examples, not source listings to show the user. Substitute actual state and translate copy consistently. Preserve all mandatory paid disclosures and actual choice content from the other references.

Scene-upload screen, when neither photo is saved:

```jsx
{@body const menuId = "<actual immutable upload-help menu ID>"}
<box gap={3}>
  <box gap={1}>
    <text>**Scene photo** · Person photo · Mode · Details · Generate · Result</text>
    <text>Scene photo · Add scene photo</text>
  </box>
  <text>Add your scene photo</text>
  <box gap={1}>
    <text>**Scene photo**</text>
    <text>Needed · The setting and framing for your composition.</text>
  </box>
  <text>Use ChatGPT’s attachment button to choose your scene photo.</text>
  <text>At least 256 × 256 pixels · up to 16 MP · up to 9 MiB per photo.</text>
  <button block onClick={() => GenUI.issueNewTurn("FLUX ui: action=upload_help; menu="+menuId)}>Photo upload help</button>
</box>
```

Person-upload screen, only after the scene is verified and the person is still missing:

```jsx
{@body const menuId = "<actual immutable person-upload-help menu ID>"}
<box gap={3}>
  <box gap={1}>
    <text>Scene photo (done) · **Person photo** · Mode · Details · Generate · Result</text>
    <text>Person photo · Add person photo</text>
  </box>
  <text>Add your person photo</text>
  <box gap={1}>
    <text>**Person photo**</text>
    <text>Needed · The person whose appearance you want to use.</text>
  </box>
  <text>Use ChatGPT’s attachment button to choose your person photo.</text>
  <text>At least 256 × 256 pixels · up to 16 MP · up to 9 MiB per photo.</text>
  <button block onClick={() => GenUI.issueNewTurn("FLUX ui: action=upload_help; menu="+menuId)}>Photo upload help</button>
</box>
```

The person screen has no scene card or scene upload instruction. Use a fresh helper menu bound to the person role. If the person file was supplied early, save/verify it after the scene without asking for it again. If both images are already verified, skip completed upload screens and present the actual next stage. An ambiguous pair uses the existing role clarification; it never asks for both files again.

For a creative decision, prepend only the stepper box to the canonical heading/radios/Continue in [choice-ui.md](choice-ui.md):

```jsx
<box gap={1}>
  <text>Scene photo (done) · Person photo (done) · Mode (done) · **Details** · Generate · Result</text>
  <text>Details · Choose pose</text>
</box>
```

This example is a fragment inside the one existing choice shell, not a second card or an instruction to repeat the pose question. Keep immutable menu IDs and all callback validation unchanged. Do not use the Details example on a mode question, an upload, an error or a saved result.

## Host boundary

The documented window.openai.uploadFile/selectFiles APIs belong to embedded MCP App views; they are not automatically callable from DIL/GenUI issueNewTurn buttons. Contextual Photo upload help buttons may explain the real picker; they never pretend to open it. This skill update does not create such a view, a server upload endpoint or a file-picker extension. Use the supported native attachment flow here. If GenUI is unavailable, fall back to the current question plus a plain-text phase/slot summary without claiming interactive cards exist.
