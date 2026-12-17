# FLUX prompting rules

Black Forest Labs' prompting rules for FLUX 3 and FLUX 3.1 Image (sources below), applied to Recast's requests. They govern **every prompt text you write**: the caption of a new image, a change or a group, and the `desc` of every layout row. [One final frame](one-final-frame.md) owns what a caption contains and in which order; this file owns how each sentence of it, and of each `desc`, is written. Run the [optimization pass](#optimization-pass) on every caption and `desc` before each `generate_image` call. For a request beyond these rules, such as a named art style, read the matching BFL guide with `list_skills` and `get_skill`.

## What the request holds

- **Image 1 is the scene** (`<ref_image_0>`), image 2 the person (`<ref_image_1>`), later images the references (`<ref_image_2>` and on), in `input_medias` order. The scene comes first, so the result keeps its frame.
- **The boxes travel beside the prompt** as `bounding_boxes`; the caption cites a row only as `<id>`.
- **Settings are not prompt text.** Grounding, aspect ratio and resolution are request fields ([generate and deliver](generate-and-deliver.md#the-request)). FLUX 3.1 Image has no negative prompt, seed, guidance or prompt-upsampling field, and Recast sends no mask: none of them appears as words in a prompt.
- **Runs differ.** With no seed the same prompt gives a different image each time, so a detail that must hold is named.

## Core rules

1. **Describe the finished image.** The caption describes the one final frame, not the process, the wish or the history of the request. Natural sentences carry relationships (who holds what, what is behind what, where light comes from); short phrases suit style, color and light.
2. **Only what is visible.** Every phrase names something a viewer could point to. Cut sentences that show nothing, and cut evaluative words: "beautiful", "stunning", "iconic", "masterpiece", "perfect", "amazing", "professional", "aesthetic".
3. **Lead with what matters most.** FLUX weighs early words more: the image's medium in one opening sentence, then the subject and its change, then the setting, then light, then framing and the small details that make it specific. BFL's template (`[Subject], [location], [style], [camera settings], [lighting], [colors], [effect], [additional elements]`) is a habit, not a checklist.
4. **Structure over length.** FLUX expands a short prompt itself; write more only for the details to control (identity, pose, garments, hair, positions, light, text). Long is fine when every sentence adds a visible, controlled detail.
5. **Be concrete.** Name visible details instead of names the model may not know ("a white tutu with a fitted bodice", not "the Swan Lake costume"). Give positions in plain words ("on the far right", "seated on the second step"), sizes against neighbours, materials, colors and counts.
6. **Commit.** One resolved choice per detail: no alternatives ("a red or blue dress"), hedges ("maybe", "somewhat"), questions or rephrasings of the same detail.
7. **Framing first when it drifts.** When a subject must fill the frame, state the subject and its framing before the surroundings; surroundings named first pull the shot wider.
8. **English, plain prose.** No keyword stacks, Markdown, lists, JSON, coordinates or parameter syntax in a caption or `desc`.

## The edit record

Every Recast caption edits image 1, so it is written as BFL's edit record:

1. **Name the image and the operation.** "Modify the street photograph `<ref_image_0>` by replacing …", "Edit the kitchen photograph `<ref_image_0>` by placing …".
2. **Give each change where, what and into what.** Name the target precisely enough that only one thing matches, by position, size, color or neighbour ("the seated woman at frame-right on the curb", not "the woman"), then what it becomes ("with `<person_1>`, the person from `<ref_image_1>`, …").
3. **Name the details that must hold.** "Preserving her facial identity, complexion and hairline", "keeping the print on the front of the T-shirt".
4. **List what stays, by name.** End with one preservation sentence naming every major element of the scene, not only "the rest of the image": "Keep the rest of the scene exactly unchanged, preserving the storefronts, the cobblestones, the parked bicycle and the other pedestrians." Name only elements that are really there.

Several changes stay in one record, each with its own place. "Remove X" is an instruction and allowed; it is not a negation.

## References

- **One tag per image, the same way every time.** Use `<ref_image_N>` and cite every image the prompt relies on. Never switch between "image 2", "the second photo" and `<ref_image_1>` for the same image, and never use `@` mentions.
- **State each image's role.** Setting: "the café in `<ref_image_0>`"; subject: "the person from `<ref_image_1>`"; product: "the handbag from `<ref_image_2>`, its gold clasp facing the camera". A reference contributes only the traits the user asked for; name each one, and only those.
- **Say how the pieces relate.** "The person from `<ref_image_1>` sits on the bench in `<ref_image_0>`, holding the cup from `<ref_image_2>` in her right hand."
- **Say how the person fits.** They take the light, perspective, scale and photographic treatment of image 1: "lit by the same low afternoon sun from the left as the rest of `<ref_image_0>`".

## Box tokens and descriptions

- **Cite every row's `<id>` once in the caption, beside the element it names**, and say its position in words too ("`<person_1>` stands at frame-right beside the doorway"). A token without a row, or a row without a token, is an error.
- **IDs are short, lowercase and unique**: `person_1`, `hair_1`, `bag_1`.
- **A `desc` describes appearance**: material, color, pose, expression and visible details, in one or two affirmative sentences about that element only. It names the element's source image ("The person from `<ref_image_1>` …"), carries the caption's choices and never contradicts it.
- **Exact text gets its own row** when there is more than one block of it, with the quoted wording in that row's `desc`.
- **Boxes guide; they do not clip.** Every claim about the result stays a description, never a guarantee.

## Photographic realism and style

- **Describe what a real camera records**, not quality labels. "Highly detailed", "ultra-realistic", "8K", "hyperrealistic", "award-winning" and "professional photo" add little; use at most one generic realism cue, and none when concrete cues carry it. Concrete cues: natural skin texture with fine pores, fine strand separation with tapered ends, visible grain, atmospheric haze, contact shadows, sharp focus on the face falling off into a softer background.
- **Match the look image 1 already has.** Describe its viewpoint, depth of field, focus, exposure, white balance, contrast, grain and color as they are, and have the person share them. Name a camera, lens or film stock only when the user asks for a different look, and then concretely ("shot on Kodak Portra 400, natural grain, warm organic color") rather than "vintage" or "cinematic".
- **One or two effects at most** (grain, bloom, motion blur, lens flare), and only ones the scene or the user's style shows.
- **A scene that is not a photo keeps its medium**: name it in the opening sentence ("flat vector illustration", "oil painting with visible impasto") and add no photographic cues.

## Light

- **Name the source, direction, quality and color**: "soft window light from the left", "low warm afternoon sun from behind, rim-lighting the hair", "flat overcast daylight".
- **Write light as something that happens**: it falls on, catches, filters through, reflects off and casts shadows across named elements ("the sun catches the loose strands at her temple and casts her shadow across the cobblestones to the right").
- **The person takes image 1's light**: the same direction, softness and color on skin, hair and clothing, with contact shadows where they touch a surface.

## Color and text

- **Exact colors are hex codes bound to one named object**: "a linen shirt in #c0392b". A plain color word suffices when the exact shade does not matter.
- **Exact text goes in double quotes**, in its exact case and punctuation, with its placement and type (weight, style, color, alignment): `the café sign above the door reads "OPEN LATE" in white condensed sans-serif capitals`. Mark a line break with `\n`. Never invent text the user did not ask for.

## Affirmative wording

FLUX has no negative prompt, and naming an unwanted thing tends to add it. Write what fills its place instead:

| Instead of                    | Write                                                    |
| ----------------------------- | -------------------------------------------------------- |
| "no people in the background" | "an empty, deserted street behind her"                   |
| "no text", "no logos"         | "clean, unmarked surfaces", "a plain unbranded tote bag" |
| "without a hat"               | "her loose hair falls to her shoulders, uncovered"       |
| "no glasses"                  | "clear, unobstructed eyes"                               |
| "not blurry"                  | "sharp focus on her face and hands"                      |
| "no wind in the hair"         | "hair hangs straight down, still"                        |
| "don't change the background" | "the background stays exactly unchanged, preserving …"   |

When an unwanted element keeps appearing, describe the wanted state more specifically and earlier in the caption, with more detail and context, rather than adding a "no …" phrase.

## Vague to specific

| Instead of                         | Write                                                                                                                  | What it adds                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| "make it look better"              | "warm the light to late-afternoon sun from the left and soften the shadows on her face; keep the background unchanged" | A visible change, and what stays         |
| "change her top"                   | "change her grey T-shirt to a #c0392b linen shirt, keeping her necklace"                                               | The target, the new value, a held detail |
| "put the person in the photo"      | "`<person_1>`, the person from `<ref_image_1>`, sits on the second café chair at frame-left, facing the camera"        | Role, position, pose                     |
| "long hair"                        | "straight light-brown hair falls behind her shoulders to mid-back, its tapered ends resting on the chair back"         | Route and endpoint                       |
| "remove the person" (two in frame) | "remove the man in the blue coat at frame-right; keep the woman at the counter unchanged"                              | Only one thing matches                   |

## Optimization pass

Run it on the caption and each `desc`, rewrite until every line holds, then send:

1. **Roles and tags**: each image is cited by its own tag, the same way throughout, with its role stated; every image the prompt relies on is cited, and no image the request does not carry.
2. **Edit record**: the opening names image 1's medium and the operation; every change says where, what and into what; one thing matches each description; the closing preservation sentence names the scene's major elements.
3. **Order**: medium, then subject and change, then setting, light and framing; the most important detail first.
4. **Visible only**: no evaluative words, quality tags, intentions or history; at most one generic realism cue; one or two effects at most.
5. **Concrete**: positions in words, colors (hex where exact), materials, counts, quoted exact text; no names standing in for appearance.
6. **Affirmative**: no "no", "without", "don't" or "avoid" phrases about the image; each is rewritten as what fills the place ("remove" instructions stay).
7. **Consistent**: caption, each `desc` and the confirmed choices agree; every `<id>` has exactly one row and one mention; light, optics and medium match image 1 or the user's stated style.
8. **Clean**: no JSON, coordinates, Markdown, parameter names, settings, seeds or negative-prompt lists.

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
