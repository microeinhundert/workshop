# FLUX 3.1 Image measured editing boxes

BFL guidance: https://docs.bfl.ai/flux_3_1/flux31_image_bounding_boxes.md and https://docs.bfl.ml/guides/prompting_editing_multi_reference.md

## Required format

Measure from actual images yourself; never ask users for BFL handles or box coordinates.

Elements like `<person_1>` and `<hair_1>` are mentioned in the affirmative editing caption and described in box rows. `compose_update` stores the rows with camelCase `srcBbox`/`tgtBbox` on the 0–1000 grid, and the Studio backend sends them beside the prompt as FLUX 3.1 Image's `bounding_boxes`: fractions of the image, `from:null` as `"target"`, and the edit instruction of each row, citing its `<id>`, at the end of the prompt. Never write the boxes into the caption.

Each row has `id` (unique lowercase token ending with a number), `from` (an attached image tag from the draft's `referenceMap`, or null), `srcBbox` (measured source box or null), `tgtBbox` (measured output box or null for deletion), and `desc` (affirmative description of the edited element). Boxes are `[top,left,bottom,right]` with four integers 0..1000, `top < bottom` and `left < right`. Convert pixel boxes as `[round(1000*top/H), round(1000*left/W), round(1000*bottom/H), round(1000*right/W)]`, with `H` and `W` the height and width of the image you measured on: reference pixels arrive as downscaled previews, so never divide preview pixels by the stored dimensions. Measure sources on the reference image and targets on the scene/base canvas. **Never swap x/y or use `[x,y,width,height]`.**

**Face box for a replacement.** When replacing a person, the `person_1` row with `from:null` also carries `faceBbox`: a tight `[top,left,bottom,right]` box on the same 0–1000 scene grid around the face of the scene person being replaced (forehead to chin, ear to ear), **without hair**. Always send it for the replacement person; never put `faceBbox` on any other row. It must lie inside that row's `tgtBbox` and cover a real face (the backend rejects a box under about 1% of the image area, an inverted box or one outside `tgtBbox`; re-measure once if the measurement may be wrong). Do not pad it: the backend adds padding. The backend blurs this face in the scene it sends to FLUX so the identity comes only from the person image; `faceBbox` is not sent in the FLUX bounding boxes.

Only box requested changes. No Keep/preservation rows, unrelated objects, background anchors or whole-image boxes. A synthesized replacement or insertion is typically `{ "id":"person_1", "from":null, "srcBbox":null, "tgtBbox":[...], "desc":"The person from <ref_image_1> at the specified position, in the selected pose and outfit." }`. A source-transfer row can use `from:"ref_image_1"` or an attached optional tag such as `ref_image_2`, plus a `srcBbox` measured on that specific image for real visible reference features. Read referenceMap after any attachment/removal; never cite an unattached image. For empty-space insertion do not add removal; for same-position replacement prefer a new replacement row over contradictory removal + addition rows. True removal uses measured source bounds and `tgtBbox:null`.

For long hair add `hair_1` for changed hair silhouette/endpoint if helpful; nested boxes can overlap a person region. Mention every hair ID in caption; use landmark-driven geometry (crown, shoulder, hem, knees, legs, seat, frame edge). For hair cropped/occluded in reference, don't fabricate source bounds: use a new row, `from:null`, and specify intended continuation. For cropped image outputs clip coordinates to frame edge. Hair-only revisions retain the full person layout under [revision execution](saved-work.md#revision-execution); measure against the original scene, never generated output. Avoid per-strand boxes.

Illustrative shape **only**, not coordinates to copy:

```json
[
  {
    "id": "person_1",
    "from": null,
    "srcBbox": null,
    "tgtBbox": [70, 550, 970, 900],
    "faceBbox": [110, 680, 230, 780],
    "desc": "The person from <ref_image_1>, standing at the selected right-hand position in the chosen pose and outfit."
  },
  {
    "id": "hair_1",
    "from": null,
    "srcBbox": null,
    "tgtBbox": [120, 610, 850, 830],
    "desc": "The person’s reference-colored hair falls behind the shoulders to the knees, with visible natural ends between the legs."
  }
]
```

For hair fall use [selected route](hair-fall-recommendations.md#persist-and-carry-the-selected-geometry), fitting projected silhouette on original scene canvas. Boxes cannot encode front/behind strand relationships; [caption prose](flux31-image-prompting.md#caption-construction) carries those, consistent with confirmed hairstyle/length/pose.

## Before submitting

Verify specific target identity, the replacement row's tight face-only `faceBbox` inside its `tgtBbox`, normalized source-image dimensions, ordering of references, measured output region, correct hair endpoint landmarks, uniqueness of IDs, and complete agreement between caption and boxes.

Then compare the person and hair boxes with the scene objects the brief keeps visible: anything the user asked to preserve and anything the caption's preservation sentence names (a sign, a bag, a shelf display). Where a box covers one, move or narrow the placement within the chosen option; if no feasible placement keeps it visible, tell the user which object will be partly hidden instead of claiming it is preserved. Region targets guide synthesis; they do not guarantee a hard mask or exact contour, so result inspection still checks for actual occlusion.

## Small or unmeasurable replacement faces

A genuine tight face box can be smaller than the backend minimum. If a visually checked tight box remains below 1% of the scene area, or the target face is occluded/unmeasurable, stop replacement preparation; do not pad over hair/body, fabricate a visible face or repeat the same failed measurement. Use the `small_face` selectable clarification in [clarification kinds](choice-ui.md#clarification-kinds): another visible supported target, insertion at a feasible placement, another scene, or hold the draft. Explain that this replacement is unsupported at the present face scale. Preserve all images and versions. Supporting the original small-face replacement requires a backend capability change; skill text cannot bypass validation. Never crop/reframe or switch the operation silently.
