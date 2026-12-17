# Generate and deliver

How the photos reach FLUX, what each `generate_image` call sends, and how results, variations and outfit-only changes are delivered. The tools and their limits are BFL's ([FLUX MCP server](https://docs.bfl.ai/api_integration/mcp_integration.md)).

## Photos

- **Photos on the user's computer**: ask for the file's path, call `request_upload_url`, PUT the file's bytes to the signed URL it returns (`curl --upload-file <path> <signed URL>`), and keep the media ID in the plan as `{id}`. Keep the signed URL out of the chat.
- **Photos at a public link**: keep the link as `{url}`; nothing is uploaded.
- **Photos found on the web**: keep the image's direct URL as `{url}` ([photos from the web](web-search.md)).
- **Earlier results**: a FLUX result is referenced by its request ID as `{id}`.
- **When the upload fails** (the signed URL cannot be reached, or the file cannot be read), ask the user for a public link to the photo instead, and say why in one sentence.

The plan keeps the photos in their order: the scene, the person, then each reference. Every request sends them in that order in `input_medias`, at most 10.

## The request

Before the first generation of the conversation, call `get_credits` once and say the balance in one sentence when it is low.

Each image is one entry of `generate_image`'s `requests`, up to 8 entries in one call. Every entry sends:

| Field            | Value                                                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `prompt`         | The caption, after the [optimization pass](flux-prompting-rules.md#optimization-pass).                                           |
| `model`          | `flux31_image`.                                                                                                                  |
| `mode`           | `quality`.                                                                                                                       |
| `grounding`      | `off`: a real product or place comes in as a checked photo ([photos from the web](web-search.md)), never from FLUX's own lookup. |
| `input_medias`   | The scene, the person and the references, in the plan's order.                                                                   |
| `bounding_boxes` | The [layout](box-layout.md) rows.                                                                                                |
| `aspect_ratio`   | `match_first_image`, so the result keeps the scene's frame.                                                                      |
| `resolution`     | `2k` for a new composition, or the user's choice (`4k` for print); a change keeps the plan's value.                              |

No `mask` and no `output_format`: the defaults hold. Several images of one plan are several entries with the same caption and layout; FLUX makes each one differently.

## Deliver

1. **Say the count first**: "Generating 1 image." or "Generating 4 images.", then call.
2. **Give each result's link.** Name each image by its number and give the result URL the tool returned, once; do not describe the image at length.
3. **Keep each request ID in the plan**, beside the caption and layout it was made from.
4. **Add one sentence**: in Surprise me, the decisions you made; in Walk through, nothing beyond an offer to change a choice.

When a call fails, call `get_credits` and say whether the balance is the cause. A request that was sent but whose result did not arrive is picked up with `get_result` and its request ID, never sent again: a second call spends again.

## Variations

More images of a finished one, with nothing changed: `generate_variations` with the image's `request_id` and the count the user named (at most 8). It reuses the original prompt, model, size and references, so the identity and the scene hold. Ask the [count question](questions.md#count) when the user names no number, then say the count before the call. Variations add their request IDs to the plan of the image they came from.

## Outfit-only changes

A new outfit, hat, bag, shoes or glasses on a finished image, with nothing else changed: `vto` with the finished image's `request_id` as the person and the wearable as the garment, given as a public URL or a FLUX request ID. It keeps the face, hair and pose and changes only the wearable.

- **One wearable per call.** For an outfit of several pieces, ask for one photo that shows them together.
- **A garment that is only an uploaded photo** cannot go to `vto`: treat the request as any other change, add the photo to the plan as a reference and build the image again.
- **Anything beyond the wearable** (the pose, the light, the placement) is a change to the plan, not a try-on.

Say the count (one image) before the call and keep the new request ID in the plan.
