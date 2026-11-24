# FLUX 3 Image measured editing boxes

BFL guidance: https://docs.bfl.ml/flux_3/flux3_image_bounding_boxes.md and https://docs.bfl.ml/guides/prompting_editing_multi_reference.md

## Required format

Elements like `<person_1>` and `<hair_1>` are mentioned in the affirmative editing caption and described in box rows. `compose_update` stores the rows with camelCase `srcBbox`/`tgtBbox`, and the Studio backend appends them to the model prompt in BFL's format (`src_bbox`/`tgt_bbox`). No standalone `boxes` API parameter is sent to BFL.

Each row has `id` (unique lowercase token ending with a number), `from` (an attached image tag from the draft's `referenceMap`, or null), `srcBbox` (measured source box or null), `tgtBbox` (measured output box or null for deletion), and `desc` (affirmative description of the edited element). Boxes are `[top,left,bottom,right]` with four integers 0..1000, `top < bottom` and `left < right`. Convert pixel boxes as `[round(1000*top/H), round(1000*left/W), round(1000*bottom/H), round(1000*right/W)]`. Measure source dimensions from the actual normalized reference image and target dimensions from the scene/base canvas. **Never swap x/y or use `[x,y,width,height]`.**

**Face box for a replacement.** When replacing a person, the `person_1` row with `from:null` also carries `faceBbox`: a tight `[top,left,bottom,right]` box on the same 0–1000 scene grid around the face of the scene person being replaced (forehead to chin, ear to ear), **without hair**. Always send it for the replacement person; never put `faceBbox` on any other row. It must lie inside that row's `tgtBbox` and cover a real face (the backend rejects a box under about 1% of the image area, an inverted box or one outside `tgtBbox`; re-measure once if the measurement may be wrong). Do not pad it: the backend adds padding. The backend blurs this face in the scene it sends to FLUX so the identity comes only from the person image; `faceBbox` is not written into the FLUX layout line.

Only box requested changes. No Keep/preservation rows, unrelated objects, background anchors or whole-image boxes. A synthesized replacement or insertion is typically `{ "id":"person_1", "from":null, "srcBbox":null, "tgtBbox":[...], "desc":"The person from <ref_image_1> at the specified position, in the selected pose and outfit." }`. A source-transfer row can use `from:"ref_image_1"` or an attached optional tag such as `ref_image_2`, plus a `srcBbox` measured on that specific image for real visible reference features. Read referenceMap after any attachment/removal; never cite an unattached image. For empty-space insertion do not add removal; for same-position replacement prefer a new replacement row over contradictory removal + addition rows. True removal uses measured source bounds and `tgtBbox:null`.

For long hair add `hair_1` for changed hair silhouette/endpoint if helpful; nested boxes can overlap a person region. Mention every hair ID in caption; use landmark-driven geometry (crown, shoulder, hem, knees, legs, seat, frame edge). For hair cropped/occluded in reference, don't fabricate source bounds: use a new row, `from:null`, and specify intended continuation. For cropped image outputs clip coordinates to frame edge. For a hair-only follow-up, retain the complete person replacement/insertion layout and update the hair geometry: each version is generated fresh from the original scene and person uploads. Never measure follow-up boxes against the generated output. Avoid one box per strand.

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

Before submitting, verify specific target identity, the replacement row's tight face-only `faceBbox` inside its `tgtBbox`, normalized source-image dimensions, ordering of references, measured output region, correct hair endpoint landmarks, uniqueness of IDs, and complete agreement between caption and boxes. Region targets guide synthesis; they do not guarantee a hard mask or exact contour.

For a hair-fall change, use the actual selected root-to-tip route from hair-fall-recommendations.md: front/back distribution, frame-relative side, visible endpoint and supported contact must agree between the caption and any hair row. Fit target bounds to the projected silhouette on the original scene canvas. A box does not encode which strands pass in front of a shoulder or behind an arm, so describe those relationships in prose; do not add a box per strand. Preserve the full person-composition layout for a fresh version and keep confirmed hairstyle, length and pose intact.

## Small or unmeasurable replacement faces

A genuine tight face box can be smaller than the backend minimum. If a visually checked tight box remains below 1% of the scene area, or the target face is occluded/unmeasurable, stop replacement preparation; do not pad over hair/body, fabricate a visible face or repeat the same failed measurement. Use the `small_face` selectable clarification in [presentation-contract.md](presentation-contract.md): another visible supported target, insertion at a feasible placement, another scene, or hold the draft. Explain that this replacement is unsupported at the present face scale. Preserve all images and versions. Supporting the original small-face replacement requires a backend capability change; skill text cannot bypass validation. Never crop/reframe or switch the operation silently.
