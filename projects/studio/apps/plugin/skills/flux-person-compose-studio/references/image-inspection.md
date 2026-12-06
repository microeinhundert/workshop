# Image pixels and visual inspection

Three tools show you pictures: compose_read (the saved references), compose_inspect_image (a finished generation) and snapshot_inspect (snapshot candidates). Call each as an ordinary tool call. Its pictures arrive as images of the tool result, and its structured result is metadata only: stored IDs, dimensions and sizes, never bytes. There is nothing to forward, decode or print.

## Result inspection

At Ready retrieve compose_result, then compose_inspect_image with the SAME draft/request IDs (group members use their own IDs). This is a read, never a paid generation. Default preview width is 960, uncropped; request 1600 or 2048 only when detail requires it. Width is a maximum preview bound, not proof of original dimensions. Compare the image with the reference pixels and the confirmed brief: visible identity resemblance/skin, hair color/length/route/endpoints, clothing, pose/contact, placement/framing, scene preservation/photographic defects and [product traits](product-references.md#user-visible-output-and-quality-check). State occlusion/resolution uncertainty, never guarantee exact identity. Automatic corrections require the separate [verification rules](generation-rules.md#verification).

## Saved reference pixels

compose_read returns one image per saved reference, each a preview of at most 1280 pixels on its longer side, in the order of the keys of `images` in its structured result; `images` reports each reference's stored width and height. Select pixel reads using [state-read rules](context-and-recovery.md#state-reads): one read once both required photos are saved, and again only after a reference changed. Empty `images` means the draft still needs its photo upload; never claim those references were inspected. Compare the generated image with the actual reference pixels and the confirmed brief before judging identity or geometry.

## Delivery failures

Judge pixels only from an image you actually see in the tool result; metadata, byte counts and dimensions are not visual inspection. When a read or inspection succeeds but shows you no image:

- Say once, in one sentence, that the picture could not be checked visually in this chat. The Studio connection is working: do not report it as lost, and do not ask the user to refresh, reconnect or start a new chat.
- Continue the workflow. Preparation goes on from the draft's metadata, the user's words and the choices made; the result is delivered with its `viewUrl` and without an observed-fit claim.
- Stop only automatic corrections: under Walk through and verify, an image that was not seen is unverified, never a mismatch.
- Retry the same read once at most. Do not ask for a re-upload of unchanged photos or of a generated image, fetch another URL, print or request base64, or buy another image.

A tool call that fails with an error follows [failure policy](context-and-recovery.md#failures) instead. User-visible media/display failures are a separate [result-delivery](result-page-handoff.md#single-result) concern.
