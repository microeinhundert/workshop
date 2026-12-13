# FLUX 3 prompting rules

The official FLUX 3 / FLUX 3.1 Image prompting rules from Black Forest Labs (sources below), adapted to what Studio sends. They apply to **every prompt text you write**: the complete caption (`compose_update.prompt`) of a first composition, a revision or a group, and the `desc` of every box row. [One final frame](flux31-image-prompting.md) owns what a Studio caption must contain and in which order; this file owns how each sentence of it, and of each `desc`, is written. Run the [optimization pass](#optimization-pass) on every caption and `desc` before each compose_update that saves them.

## What Studio sends

The prompt you write is one part of a FLUX 3.1 Image edit request the backend builds. Write for that request:

- **Image 1 is the scene** (`<ref_image_0>`), image 2 the person (`<ref_image_1>`), later images the optional references in the draft's `referenceMap` (`<ref_image_2>` and on). The scene is the base image, so the output keeps its frame.
- **The backend sends the boxes.** It appends each row's `id`, boxes and `desc` to the prompt as FLUX 3.1 `bounding_boxes`; the caption cites a row only as `<id>`.
- **Settings are not prompt text.** Grounding is always off, the aspect ratio follows the scene, and resolution is saved separately ([one final frame](flux31-image-prompting.md)). FLUX 3.1 Image has no negative prompt, seed, guidance or prompt-upsampling field, and Studio sends no mask: none of them may appear as words in a prompt.
- **Runs differ.** There is no seed, so the same prompt gives a different image each time; a prompt that must hold a detail names it.

## Core rules

1. **Describe the finished image.** The caption describes the one final frame, not the process, the wish or the request history. There is no single correct format; natural sentences carry relationships (who holds what, what is behind what, where light comes from), short phrases suit style, color and light.
2. **Only what is visible.** Every phrase names something a viewer could point to in the image. Cut sentences that describe nothing visible, and cut evaluative words: "beautiful", "stunning", "iconic", "masterpiece", "perfect", "amazing", "professional", "aesthetic".
3. **Lead with what matters most.** FLUX 3 weighs early words more. Order: image type and medium in one opening sentence, then the subject and its action or change, then the setting, then light, then framing and the small details that make it specific. BFL's template (`[Subject], [location], [style], [camera settings], [lighting], [colors], [effect], [additional elements]`) is a habit, not a rule: the component list is not a checklist to fill.
4. **Structure over length.** FLUX 3 expands a short prompt itself, so a short prompt works; write more only for the details you want to control (identity, pose, garments, hair, positions, light, text). Long is fine when every sentence adds a visible, controlled detail.
5. **Be concrete.** Name visible distinguishing details instead of names the model may not know ("a white tutu with a fitted bodice", not "the Swan Lake costume"). Give positions in plain words ("on the far right", "lower-left foreground", "seated on the second step"), sizes against neighbours, materials, colors and counts.
6. **Commit.** One resolved choice per detail: no alternatives ("a red or blue dress"), hedges ("maybe", "perhaps", "somewhat"), questions or repeated rephrasings of the same detail.
7. **Framing first when it drifts.** If a subject must fill the frame, state the subject and its framing before the environment; environmental detail placed first pulls the shot wider.
8. **English, plain prose.** No keyword stacks, Markdown, lists, JSON, coordinates or parameter syntax in a caption or `desc`.

## The edit record

Every Studio caption is an edit of image 1, so write it as BFL's edit record:

1. **Name the image and the operation.** "Modify the street photograph `<ref_image_0>` by replacing …", "Edit the kitchen photograph in `<ref_image_0>` by placing …".
2. **Give each change: where, what, into what.** Name the target precisely enough that only one thing matches, by position, size, color or neighbour ("the seated woman at frame-right on the curb", not "the woman"), then what it becomes ("with `<person_1>`, the person from `<ref_image_1>`, …"). Name the element as it is now and as it should be.
3. **Name the details that must hold.** "Preserving her facial identity, complexion and hairline", "keeping the print on the front of the T-shirt".
4. **List what stays, by name.** End with one preservation sentence that names every major element of the scene, not only "the rest of the image": "Keep the rest of the scene exactly unchanged, preserving the storefronts, the cobblestones, the parked bicycle and the other pedestrians." Name only elements that are really there.

A request with several changes keeps them in one record, each with its own location. "Remove X" is an instruction and allowed; it is not a negation.

## References

- **Refer to each image by its tag, the same way every time.** Use `<ref_image_N>` from the draft's `referenceMap`, and cite every attached image the prompt relies on. Never switch between "image 2", "the second photo" and `<ref_image_1>` for the same image, and never use `@` mentions.
- **State each image's role.** Setting: "the café in `<ref_image_0>`"; subject: "the person from `<ref_image_1>`"; product: "the handbag from `<ref_image_2>`, its gold clasp facing the camera"; style: "the knit texture of the sweater in `<ref_image_3>`". A reference can supply several features; name each one it supplies, and only those: an optional reference contributes only its requested traits.
- **Say how the pieces relate.** Name positions and interactions, not only the parts: "the person from `<ref_image_1>` sits on the bench in `<ref_image_0>`, holding the cup from `<ref_image_2>` in her right hand."
- **Say how a new element fits.** It takes the light, perspective, scale and photographic treatment of image 1: "lit by the same low afternoon sun from the left as the rest of `<ref_image_0>`".

## Box tokens and descriptions

- **Cite every row's `<id>` once in the caption, next to the element it names**, and describe its position in words too ("`<person_1>` stands at frame-right beside the doorway"). A caption token without a row, or a row without a token, is an error.
- **IDs are short, lowercase and unique**: `person_1`, `hair_1`, `bag_1`.
- **`desc` describes appearance**: material, color, pose, expression, visible details, in one or two affirmative sentences about that element only. It names the element's source image when it has one ("The person from `<ref_image_1>` …"), carries the same choices as the caption and never contradicts it.
- **Exact text gets its own row** when there is more than one block of it, with the quoted wording inside that row's `desc`.
- **Boxes guide; they do not clip.** Placement is a strong hint, not a hard constraint: the caption still says where things are, what touches what and what stays, and every claim about the result stays a description, never a guarantee.

## Photographic realism and style

- **Describe what a real camera records**, not quality labels. "Highly detailed", "ultra-realistic", "8K", "hyperrealistic", "award-winning" and "professional photo" add little; at most one generic realism cue, and none when concrete cues already carry it. Concrete cues: natural skin texture with fine pores, fine strand separation with tapered ends, visible grain, slight chromatic aberration at the edges, atmospheric haze, contact shadows, sharp focus on the face falling off into a softer background.
- **In a Studio edit, match the look image 1 already has.** Describe its viewpoint, depth of field, focus, exposure, white balance, contrast, grain and color as they are, and ask the added person to share them. Name a camera, lens or film stock only when the user asks for a different look; then name the look concretely ("shot on Kodak Portra 400, natural grain, warm organic color") instead of "vintage" or "cinematic".
- **One or two effects at most** (grain, bloom, motion blur, lens flare), and only ones the source or the user's style shows.
- **A nonphotographic source or request keeps its medium**: name it in the opening sentence ("flat vector illustration", "oil painting with visible impasto") and do not add photographic cues.

## Light

- **Name the source, direction, quality and color**: "soft window light from the left", "low warm afternoon sun from behind, rim-lighting the hair", "flat overcast daylight".
- **Write light as something that happens in the scene**: it falls on, catches, filters through, reflects off and casts shadows across named elements ("the sun catches the loose strands at her temple and casts her shadow across the cobblestones to the right").
- **The added person takes image 1's light.** Use the same direction, softness and color on skin, hair and clothing, with contact shadows where she touches a surface.

## Color and text

- **Exact colors are hex codes bound to one named object**: "a linen shirt in #c0392b". A plain color word suffices when the exact shade does not matter.
- **Exact text goes in double quotes**, in the exact case and punctuation, with its placement and its type (weight, style, color, alignment): `the café sign above the door reads "OPEN LATE" in white condensed sans-serif capitals`. Mark a line break with `\n`. Proofread the quoted string. Never invent text the user did not ask for, and do not ask for text where none should be.

## Affirmative wording, never negative prompts

FLUX 3 has no negative prompt, and naming an unwanted thing tends to add it. Write what fills its place instead:

| Instead of                    | Write                                                    |
| ----------------------------- | -------------------------------------------------------- |
| "no people in the background" | "an empty, deserted street behind her"                   |
| "no text", "no logos"         | "clean, unmarked surfaces", "a plain unbranded tote bag" |
| "without a hat"               | "her loose hair falls to her shoulders, uncovered"       |
| "no glasses"                  | "clear, unobstructed eyes"                               |
| "not blurry"                  | "sharp focus on her face and hands"                      |
| "no wind in the hair"         | "hair hangs straight down, still"                        |
| "don't change the background" | "the background stays exactly unchanged, preserving …"   |

When an unwanted element keeps appearing in results, describe the wanted state more specifically and earlier in the caption, add detail about it, and give it context; do not add a "no …" phrase.

## Vague to specific

| Instead of                         | Write                                                                                                                  | What it adds                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| "make it look better"              | "warm the light to late-afternoon sun from the left and soften the shadows on her face; keep the background unchanged" | A visible change, and what stays         |
| "change her top"                   | "change her grey T-shirt to a #c0392b linen shirt, keeping her necklace"                                               | The target, the new value, a held detail |
| "put the person in the photo"      | "`<person_1>`, the person from `<ref_image_1>`, sits on the second café chair at frame-left, facing the camera"        | Role, position, pose                     |
| "long hair"                        | "straight light-brown hair falls behind her shoulders to mid-back, its tapered ends resting on the chair back"         | Route and endpoint                       |
| "remove the person" (two in frame) | "remove the man in the blue coat at frame-right; keep the woman at the counter unchanged"                              | Only one thing matches                   |

## Optimization pass

Run it on the caption and on each `desc`, rewrite until every line holds, then save:

1. **Roles and tags:** each image is cited by its own tag, the same way throughout, with its role stated; every attached image the prompt relies on is cited, and no unattached one.
2. **Edit record:** the opening names the medium of image 1 and the operation; every change says where, what and into what; one target matches each description; the closing preservation sentence names the scene's major elements.
3. **Order:** medium, then subject and change, then setting, light and framing; the most important detail comes first.
4. **Visible only:** no evaluative words, quality tags, intentions or history; at most one generic realism cue; one or two effects at most.
5. **Concrete:** positions in words, colors (hex where exact), materials, counts, quoted exact text; no names standing in for appearance.
6. **Affirmative:** no "no", "without", "don't" or "avoid" phrases about the image; each is rewritten as what fills the place ("remove" instructions stay).
7. **Consistent:** caption, each `desc` and the confirmed choices agree; every `<id>` has exactly one row and one mention; light, optics and medium match image 1 or the user's stated style.
8. **Clean:** no JSON, coordinates, Markdown, parameter names, settings (resolution, aspect ratio, grounding), seeds or negative-prompt lists.

## Sources

- Prompting guide overview: https://docs.bfl.ai/guides/prompting_summary.md
- Prompt basics: https://docs.bfl.ai/guides/prompting_unified_basics.md
- Building a good prompt: https://docs.bfl.ai/guides/prompting_unified_building.md
- Style, aesthetics and text: https://docs.bfl.ai/guides/prompting_unified_style.md
- Technical parameters and working without negative prompts: https://docs.bfl.ai/guides/prompting_unified_technical.md
- Prompt reference (camera, lighting, style, model notes): https://docs.bfl.ai/guides/prompting_unified_reference.md
- Layout prompts: https://docs.bfl.ai/guides/prompting_layout.md
- Image editing: https://docs.bfl.ai/guides/prompting_editing_overview.md
- Single-reference editing: https://docs.bfl.ai/guides/prompting_editing_single_reference.md
- Multi-reference editing: https://docs.bfl.ai/guides/prompting_editing_multi_reference.md
- FLUX 3.1 Image: https://docs.bfl.ai/flux_3_1/flux31_image_overview.md
- FLUX 3.1 Image editing: https://docs.bfl.ai/flux_3_1/flux31_image_edit.md
- FLUX 3.1 Image bounding boxes: https://docs.bfl.ai/flux_3_1/flux31_image_bounding_boxes.md
