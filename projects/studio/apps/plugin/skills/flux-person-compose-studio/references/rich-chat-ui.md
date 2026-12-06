# Composition shell

This display shell uses the [presentation contract](presentation-contract.md); it creates no backend stages, authorization or separate state machine.

## Native stepper

Use ChatGPT's actual native segmented stepper: six segments, visible labels disabled, above the task heading. Internal phase order is scene photo, person photo, mode, details, generation, result; names never appear as step labels. No phase names/numbers/done markers/legend/percentages/captions beside or below segments. Retain normal headings/status and supported accessibility semantics.

Resolve component name, segmented appearance, count, completion/current-step indexing and label visibility from the current host's supplied schema. Never guess a `<stepper>` tag, props or whether current means complete. It is display-only, no navigation/mutation callbacks. If unavailable, labels cannot be hidden, host is text-only or state insufficient, omit the stepper and continue. No character/Unicode/ASCII bars, emoji, images, HTML/CSS/box imitations, phase lists or substitute percentage bars. Rendering never blocks work or requires user action.

| Verified state                                                                   | Completed segments from left                                                                                                                                                                   |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scene missing                                                                    | 0                                                                                                                                                                                              |
| Scene saved; person missing/save failed                                          | 1                                                                                                                                                                                              |
| Both photos saved; mode unanswered                                               | 2                                                                                                                                                                                              |
| Mode confirmed; choices/count/prompt/layout/products remain                      | 3                                                                                                                                                                                              |
| Complete plan verified, before submission or active Pending/Reasoning/Generating | 4                                                                                                                                                                                              |
| Ready stored, delivery incomplete                                                | 5                                                                                                                                                                                              |
| Ready output delivered                                                           | 6 (delivery, not quality guarantee)                                                                                                                                                            |
| Submission failed/unknown                                                        | At most 4, based on verified plan                                                                                                                                                              |
| Group                                                                            | 4 while tracked original members active; 5 when settled with Ready images but delivery incomplete; 6 only Ready delivery with no failed/uncertain members. Partial/attention stays incomplete. |

A failed replacement/hold/stop retains justified verified fill; paused/error copy goes outside the strip. Held/save-only complete plans can fill 4, not generation/result without those events. Child revisions inherit only verified photo/mode phases; reverify changed details and measure generation/result against the child. **New version** remains ordinary copy; no parent-generation claim. Show on initial screen/meaningful phase changes, not every short poll/search update. Omit for connection-only, library/deletion and unrelated information.

## Chat cards

Some hosts draw the Studio's own cards beside a tool result. The eight draft tools (compose_create, compose_draft_state, compose_read, compose_attach_image_url, compose_attach_snapshot, compose_update, compose_remove_reference, compose_request_reference) link the draft card: scene and person thumbnails, prompt and options, the scene and person pictures, each the upload control of its own photo while the draft awaits a photo or its mode (a press on the picture, or on its dashed slot while empty, opens the picker; either photo first, and a saved one can be replaced), an upload button only for a requested reference photo, the mode buttons once both photos are saved and, for a snapshot scene, the credit and the share-alike note. The five result tools (compose_generate, compose_result, compose_poll, compose_group_status, compose_poll_group) link the result card: the images, their size, model and date, and the Download and Details buttons; the card of compose_generate follows its generation and shows the image once it is ready. Apart from the photo upload and the mode buttons, a card only shows what its tool result holds, never the state the draft is in, who it waits for or what comes next (the card carries no status chip, so say these in text); every other change goes through the chat.

- When the host shows the card, do not repeat in text what it shows: no thumbnail captions, prompt or option lists, status lines, credit or share-alike note, image list, size, model, date or Download/Details links. Say only what the card does not: the next question, an error, the paid-action disclosure, what changed and why.
- When the host shows no card (no widget support, or the tool result carries none), describe the draft or the result in text as the [presentation contract](presentation-contract.md#rendering) says, with its links.
- The [native stepper](#native-stepper), the [photo cards](#photo-cards), the [choice body](choice-ui.md#choice-body) and [result delivery](result-page-handoff.md#single-result) are unchanged: a chat card replaces none of them.

## Photo cards

Follow [attachments](draft-rules.md#attachments): the draft card takes the scene, then the person, then the mode, and posts no message after a photo (`photo_saved` is for [reference photos](draft-rules.md#optional-references) only). Use this fixed role substitution:

| Role   | Heading                   | Card label       | Purpose                                       |
| ------ | ------------------------- | ---------------- | --------------------------------------------- |
| scene  | **Add your scene photo**  | **Scene photo**  | The setting and framing for your composition. |
| person | **Add your person photo** | **Person photo** | The person whose appearance you want to use.  |

Snapshot candidates for the scene are shown by the snapshot_preview card, not as photo cards ([candidates](snapshot-scenes.md#candidates)).

Status vocabulary: **Needed**, **Received — not yet saved**, **Saving**, **Saved**, **Upload failed**, **Saved — replacement failed** when a valid earlier photo remains. Saved cards may show actual format/dimensions/host filename; no invented thumbnail/private URL. Optional references use **Reference: {purpose} — Saved** after verification, not empty required slots; product attribution follows its response state.

Canonical missing-photo body (one block per missing role, substituting role-table values and the actual helper menu; prepend the supported stepper). Show the draft card with compose_create or compose_draft_state first:

```jsx
{@body const menuId = "<actual immutable role-bound upload-help menu ID>"}
{@body const role = "scene"}
{@body const heading = "Add your scene photo"}
{@body const label = "Scene photo"}
{@body const purpose = "The setting and framing for your composition."}
<box gap={3}>
  <text>{heading}</text>
  <box gap={1}>
    <text>**{label}**</text>
    <text>Needed · {purpose}</text>
  </box>
  <text>Press the {role} picture on the draft card above (**Upload your {role} photo**) to choose your {role} photo, then choose the mode there.</text>
  <text>At least 256 × 256 pixels · up to 16 MP · up to 9 MiB per photo.</text>
  <button block onClick={() => GenUI.issueNewTurn("FLUX ui: action=upload_help; menu="+menuId)}>Photo upload help</button>
</box>
```

Format support is in [attachments](draft-rules.md#attachments). A failed upload shows its reason and a way to choose another photo in the card itself. Without an upload control the card says so; follow [attachments](draft-rules.md#attachments). The body has no Continue, dummy dropzone or disabled Browse/Upload button, and `GenUI.issueNewTurn` cannot select files. Unsupported GenUI uses the [text fallback](presentation-contract.md#rendering) without claiming cards exist.
