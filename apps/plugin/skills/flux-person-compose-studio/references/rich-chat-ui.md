# Rich composition shell: stepper and photo upload cards

Read with [presentation-contract.md](presentation-contract.md) before composition responses. This reference adds a display shell to the existing graph; it does not define backend stages, new tool arguments, a second questionnaire or generation authorization.

## Composition stepper

Render **ChatGPT’s actual native segmented stepper**, with six segments and visible step labels disabled, above the existing task heading. Use the native component exposed by the current ChatGPT intelligent-UI/GenUI host, not text characters, Unicode/ASCII bars, emoji, images, custom HTML/CSS or boxes imitating segments. The internal phase order is scene photo, person photo, mode, details, generation and result; these names are routing data only, never visible step labels. No phase names, numbers, done markers, legend, percentage, phase/task caption or labels under the segments. Keep the ordinary screen heading, question and actual status/error copy.

Resolve the component name, segmented appearance, segment count, completion/current-step semantics and label-visibility setting from the current host’s supplied component schema. Map the verified completion count below to that documented contract; never assume a prop name, zero/one-based index or that the current segment means completed. Do not invent a `<stepper>` tag or new props when the host schema is unavailable. The stepper is display-only, without navigation or mutation callbacks; retain supported native accessibility semantics without visible step labels.

If this host does not expose the native segmented component or cannot hide its labels, **omit the stepper** and continue the ordinary question/tool workflow. A text-only host omits it too. Never substitute character art, a phase-name list, a percentage bar or a custom imitation, and never ask the user to act just to make the stepper render. Native-stepper availability is presentation only, never a generation blocker.

Derive the fill only from verified saved state, never elapsed time or guesses. The native stepper is not a second state machine and is never a turn boundary: completing a phase immediately dispatches available work under the main continuation contract. Catalog choices and contextual actions retain their existing meanings.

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
| Submission failed or outcome unknown | At most four, according to the verified plan. Describe failure/uncertainty in the normal status copy, never on the stepper. Preserve IDs. |
| Group with mixed states | Four while any tracked original members are active; five when settled with stored Ready results but inspection/delivery unfinished. Six only for an inspected Ready group delivered without failed/uncertain members; partial/unverified/attention outcomes remain incomplete and keep actual counts in the result copy. |

A failed replacement retains the fill justified by any still-valid previously saved photo; an error cannot erase verified unchanged state. A hold/stop retains the verified segment fill; put **paused** only in ordinary status copy, never on the stepper. A complete held/save-only plan may fill the first four segments, but cannot fill generation/result without those events. If saved context is insufficient, omit the stepper. Omit it for connection-only errors, library/deletion management and unrelated informational questions. Show it on the initial screen and meaningful phase changes, not every short polling/search update.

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

These examples show the screen body, not a substitute stepper implementation or source listings to show the user. Prepend exactly one real native segmented stepper using the verified host schema when available: scene-upload body has zero completed segments; person-upload body has one. Apply the mapping above for other screens. Substitute actual state and translate copy consistently; preserve paid disclosures and actual choice content.

Scene-upload screen, when neither photo is saved:

```jsx
{@body const menuId = "<actual immutable upload-help menu ID>"}
<box gap={3}>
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

For a creative decision, prepend exactly one native segmented stepper to the canonical heading/radios/Continue body in [choice-ui.md](choice-ui.md), using the host’s verified component API. A mode question has two completed segments; a missing creative choice after mode confirmation has three. The ordinary question heading remains the only visible task label. Do not render a second card, a code placeholder or another navigation control. If native rendering is unavailable, omit only the stepper and keep the normal choice body.

## Host boundary

The documented window.openai.uploadFile/selectFiles APIs belong to embedded MCP App views; they are not automatically callable from DIL/GenUI issueNewTurn buttons. Contextual Photo upload help buttons may explain the real picker; they never pretend to open it. This skill update does not create such a view, a server upload endpoint or a file-picker extension. Use the supported native attachment flow here. If GenUI is unavailable, omit the native stepper and fall back to the current question and the current photo’s status without claiming interactive cards exist.
