# Rich composition shell: stepper and photo upload cards

Read with [presentation-contract.md](presentation-contract.md) before composition responses. This reference adds a display shell to the existing graph; it does not define backend stages, new tool arguments, a second questionnaire or generation authorization.

## Composition stepper

Render **one unlabeled strip of exactly six equal bar segments**, above the existing task heading. The internal phase order is scene photo, person photo, mode, details, generation and result; these names are for routing only and must not appear as step labels. No visible phase names, numbers, `(done)` markers, legend, percentage, second phase/task caption or labels under the segments. Keep the ordinary screen heading, question and actual status/error copy; those explain the current task without labeling the stepper.

Use the existing `<text>` primitive for the strip: `▰` for a verified completed phase and `▱` for an incomplete phase, separated by single spaces, e.g. `<text>▰ ▰ ▰ ▱ ▱ ▱</text>`. Every segment has the same glyph width; do not replace the strip with circles, a labeled phase list or a continuous percentage bar. This is a display-only segmented strip, not a claim that a native `<stepper>` component exists. Do not invent component props, CSS, navigation callbacks or clickable segments. In a text-only host use the same unlabeled strip if supported; otherwise omit it, never substitute a labeled step list. Retain the ordinary task heading/status for context and accessibility.

Derive the fill only from verified saved state, never elapsed time or guesses. The strip is not a second state machine and is never a turn boundary: completing a phase immediately dispatches available work under the main continuation contract. Catalog choices and contextual actions retain their existing meanings.

| Actual state | Filled segments, from the left |
| --- | --- |
| No valid saved scene | None. Ask only for the scene. |
| Scene verified; person missing or its save failed | One. Ask only for the person. |
| Both photos verified; mode genuinely unanswered | Two. |
| Mode confirmed; choices, count, prompt/layout or product-reference work remains | Three. The details segment stays incomplete during internal preparation. |
| Complete plan verified; submission not yet confirmed | Four. Continue preflight/submission under the existing intent; no waiting gate. |
| Paid submission confirmed; Pending/Reasoning/Generating | Four. Keep polling; the generation segment is incomplete. |
| Ready image stored; inspection underway or pixels unavailable | Five. Unverified results never fill the final segment. |
| Inspected Ready output delivered | Six. This records delivery, not a quality guarantee. |
| Submission failed or outcome unknown | At most four, according to the verified plan. Describe failure/uncertainty in the normal status copy, never on the strip. Preserve IDs. |
| Group with mixed states | Four while any tracked original members are active; five when settled with stored Ready results but inspection/delivery unfinished. Six only for an inspected Ready group delivered without failed/uncertain members; partial/unverified/attention outcomes remain incomplete and keep actual counts in the result copy. |

A failed replacement retains the fill justified by any still-valid previously saved photo; an error cannot erase verified unchanged state. A hold/stop retains the verified segment fill; put **paused** only in ordinary status copy, never on the strip. A complete held/save-only plan may fill the first four segments, but cannot fill generation/result without those events. If saved context is insufficient, omit the strip. Omit it for connection-only errors, gallery/deletion management and unrelated informational questions. Show it on the initial screen and meaningful phase changes, not every short polling/search update.

For child revisions, inherit only verified photo/mode phases. Rebuild and verify changed details before filling that segment; generation/result refer only to the child. **New version** or **Correction {ordinal} of {authorized limit}** remains normal status copy outside the strip. Never reset the shared correction budget or claim the parent was newly generated.

## Photo upload cards

On each required-photo screen show exactly one nested `<box gap={1}>` card for the current role, with a bold role label, one status line and one short purpose sentence. First ask for the scene alone. Only after compose_attach_image and compose_read verify the scene is saved, ask for the person alone in the next upload screen. Never show both photo cards, a second empty slot, a combined upload checklist or a request to upload both photos. The stepper may mark an earlier verified photo done; it is not another upload card or request.

- **Scene photo**: “The setting and framing for your composition.”
- **Person photo**: “The person whose appearance you want to use.”
- Status vocabulary: **Needed**, **Received — not yet saved**, **Saving**, **Saved**, **Upload failed**. Use **Saved — replacement failed** when an earlier verified photo remains usable after a failed replacement.
- For a saved current-photo card, show actual stored format and dimensions when available. Show the original filename only when the host actually supplies it. Never manufacture thumbnail URLs or expose signed/private asset URLs; a visual thumbnail is not required for a useful file card.
- Below the current photo card show exactly one instruction: **Use ChatGPT’s attachment button to choose your {scene/person} photo.** Use a camera/library option only if the host actually offers it. Add a compact help line: **At least 256 × 256 pixels · up to 16 MP · up to 9 MiB per photo.** Supported format details are available from the existing attachment rules; do not incorrectly restrict HEIC or other accepted photos.
- Do not put a GenUI Upload button, dummy dropzone, disabled Browse button or Continue under a missing file. This existing GenUI flow has no documented callback that opens the native picker. The real file control is ChatGPT’s attachment picker. `GenUI.issueNewTurn` cannot select a file, and an invented file ID is never acceptable.
- A selected file is Received until compose_attach_image and compose_read verify storage. Then move automatically to the next actual stage: scene saved → person-only screen; person saved with verified scene → apply the saved-mode guard and continue to the actual next decision/work. Never advance to person while scene storage is unconfirmed or failed. If both photos are already supplied with clear roles, save/verify them in order without asking for another upload. An ambiguous role uses one `photo_role` clarification with an immutable mapping to the actual host files, as defined in presentation-contract.md, not a guessed assignment.
- On failure keep any valid saved photo, put the actual actionable reason beneath the current photo card, and request only the necessary correction. Missing host binding or unchanged transport errors do not mean the user should upload the same photo again. Use the existing typed-error rule and stop when configuration must be fixed.

Optional references appear only when requested or acquired under the exact-product rule. Use a compact **Reference: {purpose} — Saved** row after verification, not extra empty required slots. Do not turn the current-photo screen into a multi-image upload checklist or add a blanket reference stage. Source links for web products retain their existing attribution layout.

## Canonical composition shells

These are live GenUI layout examples, not source listings to show the user. Substitute actual state and translate copy consistently. Preserve all mandatory paid disclosures and actual choice content from the other references.

Scene-upload screen, when neither photo is saved:

```jsx
{@body const menuId = "<actual immutable upload-help menu ID>"}
<box gap={3}>
  <text>▱ ▱ ▱ ▱ ▱ ▱</text>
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
  <text>▰ ▱ ▱ ▱ ▱ ▱</text>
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

For a creative decision, prepend only the unlabeled segmented strip to the canonical heading/radios/Continue in [choice-ui.md](choice-ui.md):

```jsx
<text>▰ ▰ ▰ ▱ ▱ ▱</text>
```

This example is a fragment inside the one existing choice shell, not a second card or an instruction to repeat the pose question. Keep immutable menu IDs and all callback validation unchanged. Do not use the Details example on a mode question, an upload, an error or a saved result.

## Host boundary

The documented window.openai.uploadFile/selectFiles APIs belong to embedded MCP App views; they are not automatically callable from DIL/GenUI issueNewTurn buttons. Contextual Photo upload help buttons may explain the real picker; they never pretend to open it. This skill update does not create such a view, a server upload endpoint or a file-picker extension. Use the supported native attachment flow here. If GenUI is unavailable, fall back to the current question plus the unlabeled strip if supported and the current photo’s status without claiming interactive cards exist.
