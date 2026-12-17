# Generate and deliver

How the photos reach FLUX, what each `studio_runs_create` call sends, and how results, variations and outfit-only changes are delivered. The tools and their limits are BFL's ([FLUX MCP server](https://docs.bfl.ai/api_integration/mcp_integration.md)); where this file and a tool's own schema differ, follow the schema.

## Photos

FLUX takes a photo only as a file of the user's Studio Library, named by its asset ID. The plan keeps that ID.

- **Photos on the user's computer**: ask for the file's path, then [upload](#uploading) it.
- **Photos at a public link or found on the web** ([photos from the web](web-search.md)): download the image file into a new temporary folder, look at it, then [upload](#uploading) it.
- **Photos already in the Library**: find an upload by name with `studio_uploads_list` and any image by what it shows with `studio_assets_search`, and use its asset ID.
- **Earlier results**: use the result's own asset ID.

The plan keeps the photos in their order: the scene, the person, then each reference, at most 10. Before the first run with a photo, call `studio_references_check` with `modelId: "flux-3.1-image"` and the plan's asset IDs; for each file it answers with `shrink`, call `studio_assets_fit` and keep the original's asset ID.

### Uploading

1. Send PNG, JPEG or WebP. Convert a copy of any other format, such as HEIC, to JPEG and leave the original as it is.
2. Call `studio_uploads_start` with the file's `contentType` and its size in bytes as `byteSize`.
3. PUT the file to the returned `uploadUrl` with exactly the returned `uploadHeaders`: `curl --fail --upload-file "<path>" -H "<name>: <value>" "<uploadUrl>"`, one `-H` per header.
4. Call `studio_uploads_complete` with the `uploadId`. The asset ID it returns goes into the plan.

When the upload fails, say why in one sentence, ask the user to upload the photo in the [Studio Library](https://flux.bfl.ai/studio/library) and find it there with `studio_uploads_list`.

## The request

Before the first generation of the conversation, call `studio_credits_get` once and say the balance in one sentence when it is low.

One `studio_runs_create` call is one **run**: one caption and layout, made 1 to 4 times.

| Field                      | Value                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `prompt`                   | The caption, after the [optimization pass](flux-prompting-rules.md#optimization-pass).                                             |
| `model`                    | `flux-3.1-image`.                                                                                                                  |
| `inputs`                   | One `{"role": "reference", "assetId": …}` each for the scene, the person and the references, in the plan's order.                  |
| `outputs`                  | The number of images, 1 to 4.                                                                                                      |
| `boardId`                  | The board of the plan's first run, so a composition stays together; left out on that first run.                                    |
| `parameters.mode`          | `quality`.                                                                                                                         |
| `parameters.grounding`     | `false`: a real product or place comes in as a checked photo ([photos from the web](web-search.md)), never from FLUX's own lookup. |
| `parameters.boundingBoxes` | The [layout](box-layout.md) rows.                                                                                                  |
| `parameters.aspectRatio`   | `match_first_image`, so the result keeps the scene's frame.                                                                        |
| `parameters.resolution`    | `4MP` for a new composition, or the user's choice (`16MP` for print); a change keeps the plan's value.                             |

Leave every other field and setting out, the `mask` role included: the defaults hold. The outputs of one run share its caption and layout, and FLUX makes each one differently. More than 4 images are several runs with the same fields, sent one after the other until the count is reached.

## Deliver

1. **Say the count first**: "Generating 1 image." or "Generating 4 images.", then call.
2. **Wait for the run.** Images come back finished. When the answer's status is still `queued` or `processing`, call `studio_runs_get` with the `runId` and `waitSeconds: 45` until it is `done` or `failed`.
3. **Give each result's link.** Name each image by its number and link the URL the tool returned once, as a Markdown link, without describing the image at length. The link expires: say that the [Studio Library](https://flux.bfl.ai/studio/library) keeps the image, and call `studio_assets_get` when the user needs a fresh link.
4. **Keep the run ID and each asset ID in the plan**, beside the caption and layout they were made from.
5. **Add one sentence**: in Surprise me, the decisions you made; in Walk through, nothing beyond an offer to change a choice.

When something goes wrong:

- **The call is refused** → Read its `code` and `message`. Call `studio_credits_get` and say whether the balance is the cause; a refused field is corrected against the tool's schema and sent again.
- **An output failed** → It is not charged. Say what the run's `errors` name and try it once more with `studio_runs_retry` under the same paid intent; a second failure goes to the user.
- **No answer arrived** → Find the run with `studio_runs_list` (`createdVia: "mcp"`, newest first) and pick it up with `studio_runs_get`. Send the request again only when no such run exists: a second run spends again.

## Variations

More images of a finished one, with nothing changed: `studio_runs_create` with the finished run's `prompt`, `inputs`, `model` and `parameters` unchanged, its run ID as `parentRunId`, `relation: "regenerate"`, and the count the user named (at most 8, in runs of up to 4). Take the fields from the plan, or from `studio_runs_get` for a run made outside this conversation, so the identity and the scene hold. Ask the [count question](questions.md#count) when the user names no number, then say the count before the call. Variations add their run and asset IDs to the plan of the image they came from.

## Outfit-only changes

New clothes, a hat or shoes on a finished image, with nothing else changed: `studio_tools_run` with `toolId: "virtual-try-on"` and these fields. It keeps the face, hair and pose and changes only what is worn ([virtual try-on](https://docs.bfl.ai/flux_tools/flux_vto.md)).

- **`inputs`**: the finished image's asset ID with the role `source_image`, then one to four photos of the garments, each with the role `garment`. A garment photo reaches the Library like any other [photo](#photos).
- **`prompt`**: "The person of image 1, maintaining exactly their face and pose, wearing the … of image 2.", naming each garment's fit, color and kind, and image 3 and on for further garments. From a photo of someone else wearing it, name only the garment to take.

Two requests are a change to the plan instead:

- **A finished image above 4 megapixels**: the try-on would return it at about 1 megapixel.
- **Anything beyond the clothes, hat and shoes** (a bag, glasses, the pose, the light, the placement).

Say the count (one image) before the call and keep the new run and asset IDs in the plan.
