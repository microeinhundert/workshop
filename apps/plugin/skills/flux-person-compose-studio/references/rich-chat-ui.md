# Composition shell

This display shell uses the [presentation contract](presentation-contract.md); it creates no backend stages, authorization or separate state machine.

## Native stepper

Use ChatGPT's actual native segmented stepper: six segments, visible labels disabled, above the task heading. Internal phase order is scene photo, person photo, mode, details, generation, result; names never appear as step labels. No phase names/numbers/done markers/legend/percentages/captions beside or below segments. Retain normal headings/status and supported accessibility semantics.

Resolve component name, segmented appearance, count, completion/current-step indexing and label visibility from the current host's supplied schema. Never guess a `<stepper>` tag, props or whether current means complete. It is display-only, no navigation/mutation callbacks. If unavailable, labels cannot be hidden, host is text-only or state insufficient, omit the stepper and continue. No character/Unicode/ASCII bars, emoji, images, HTML/CSS/box imitations, phase lists or substitute percentage bars. Rendering never blocks work or requires user action.

| Verified state                                                                   | Completed segments from left                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scene missing                                                                    | 0                                                                                                                                                                                                                              |
| Scene saved; person missing/save failed                                          | 1                                                                                                                                                                                                                              |
| Both photos saved; mode unanswered                                               | 2                                                                                                                                                                                                                              |
| Mode confirmed; choices/count/prompt/layout/products remain                      | 3                                                                                                                                                                                                                              |
| Complete plan verified, before submission or active Pending/Reasoning/Generating | 4                                                                                                                                                                                                                              |
| Ready stored, inspecting or pixels unavailable                                   | 5                                                                                                                                                                                                                              |
| Inspected Ready output delivered                                                 | 6 (delivery, not quality guarantee)                                                                                                                                                                                            |
| Submission failed/unknown                                                        | At most 4, based on verified plan                                                                                                                                                                                              |
| Group                                                                            | 4 while tracked original members active; 5 when settled with Ready images but inspection/delivery incomplete; 6 only inspected Ready delivery with no failed/uncertain members. Partial/unverified/attention stays incomplete. |

A failed replacement/hold/stop retains justified verified fill; paused/error copy goes outside the strip. Held/save-only complete plans can fill 4, not generation/result without those events. Child revisions inherit only verified photo/mode phases; reverify changed details and measure generation/result against the child. **New version** / correction ordinal remains ordinary copy; no budget reset or parent-generation claim. Show on initial screen/meaningful phase changes, not every short poll/search update. Omit for connection-only, library/deletion and unrelated information.

## Photo cards

Follow [attachment ordering and verification](draft-rules.md#attachments): scene then person, one current-role card only. No second empty slot, combined checklist or request for both. Use this fixed role substitution:

| Role   | Heading                   | Card label       | Purpose                                       |
| ------ | ------------------------- | ---------------- | --------------------------------------------- |
| scene  | **Add your scene photo**  | **Scene photo**  | The setting and framing for your composition. |
| person | **Add your person photo** | **Person photo** | The person whose appearance you want to use.  |

Snapshot candidates for the scene reuse the Scene photo card ([candidates](snapshot-scenes.md#candidates)).

Status vocabulary: **Needed**, **Received — not yet saved**, **Saving**, **Saved**, **Upload failed**, **Saved — replacement failed** when a valid earlier photo remains. Saved cards may show actual format/dimensions/host filename; no invented thumbnail/private URL. Optional references use **Reference: {purpose} — Saved** after verification, not empty required slots; product attribution follows its response state.

Canonical missing-photo body (substitute role-table values and actual helper menu; prepend the supported stepper):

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
  <text>Use ChatGPT’s attachment button to choose your {role} photo.</text>
  <text>At least 256 × 256 pixels · up to 16 MP · up to 9 MiB per photo.</text>
  <button block onClick={() => GenUI.issueNewTurn("FLUX ui: action=upload_help; menu="+menuId)}>Photo upload help</button>
</box>
```

Use camera/library only if actually offered; format support is in [attachments](draft-rules.md#attachments). On failure retain the current card/valid saved photo, actual actionable reason and [permitted recovery](presentation-contract.md#response-states). Missing picker has no Continue, dummy dropzone or disabled Browse/Upload button. `GenUI.issueNewTurn` cannot select files. `window.openai.uploadFile/selectFiles` belong to embedded MCP App views, not automatically DIL callbacks; this shell creates neither such a view nor an upload endpoint. Unsupported GenUI uses the [text fallback](presentation-contract.md#rendering) without claiming cards exist.
