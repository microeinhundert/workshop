# Image pixels and visual inspection

## Result inspection

At Ready retrieve `compose_result`, then `compose_inspect_image` with the SAME draft/request IDs (group members use their own IDs). This is a read, never a paid generation. Default preview width is 960, uncropped; request 1600 or 2048 only when detail requires it. Width is a maximum preview bound, not proof of original dimensions. Compare actual reference pixels and confirmed brief: visible identity resemblance/skin, hair color/length/route/endpoints, clothing, pose/contact, placement/framing, scene preservation/photographic defects and [product traits](product-references.md#user-visible-output-and-quality-check). State occlusion/resolution uncertainty, never guarantee exact identity. Automatic corrections require the separate [verification rules](generation-rules.md#verification).

The inspection result has the existing metadata fields plus a typed MCP image block at `image`. Full MCP clients also receive native image content. Code-mode clients may expose only `structuredContent` as the returned JavaScript value; such a value does not have the outer `content` array. The image field preserves the pixels across that projection.

Call `compose_inspect_image` inside the host's code tool and keep its response in `result`. Run this forwarding block in the same code cell. It accepts either the full MCP envelope or the structured result. Forwarding with the host's `image(...)` helper is the step that gives the model pixels; printing metadata does not do that.

```javascript
const payload = result.structuredContent ?? result;
if (!payload.image || payload.image.type !== 'image' || !payload.image.data) {
  text({ visualInspection: 'unavailable', reason: 'Inspection image missing from the tool result. Stop automatic corrections and refresh the plugin connection.' });
} else {
  image(payload.image);
  text({ draftId: payload.draftId, requestId: payload.requestId, mime: payload.mime, size: payload.size, previewWidth: payload.previewWidth });
}
```

Never print `result`, `payload`, the image block or base64. Metadata and pixels travel separately: the text output is a small summary, and the image helper sends a multimodal image item. Do not convert the image into Markdown, fetch another URL, upload it again, or create another generation to recover a forwarding failure.

After the code call require an actual model-visible image item before judging pixels; otherwise follow [delivery failures](#delivery-failures).

## Saved reference pixels

compose_read delivers each saved reference as a preview of at most 1280 pixels on its longer side, while `images` reports the stored width and height. It preserves the typed image blocks at imageContents: an object keyed by slot exactly like its metadata-only images object, not an array, so iterate its keys rather than indexing or mapping it. Select pixel reads using [state-read rules](context-and-recovery.md#state-reads). For a necessary pixel read, use this block in the same code cell as that read. It accepts both full MCP and structured-only results and forwards every saved reference once, with imageSlots recording the exact emitted image order in the metadata. Do not also forward the native content array and duplicate the same images.

```javascript
const payload = result.structuredContent ?? result;
const slots = Object.keys(payload.images ?? {});
const blocks = payload.imageContents ?? {};
if (!payload.id || !payload.images || Object.keys(blocks).length !== slots.length || slots.some((slot) => !blocks[slot] || blocks[slot].type !== 'image' || !blocks[slot].data)) {
  text({ referenceInspection: 'unavailable', reason: 'Saved reference pixels are missing. Stop preparation and automatic corrections; refresh the Studio connection.' });
} else {
  for (const slot of slots) image(blocks[slot]);
  text({ draftId: payload.id, imageSlots: slots, images: payload.images, referenceMap: payload.referenceMap, nextStage: payload.nextStage });
}
```

Do not print imageContents, the full read response, or base64. Empty saved images means the draft still needs its native upload step; never claim those references were inspected. For a read with saved images, missing/incomplete typed blocks is a connection/version failure, not a reason to ask for unchanged uploads. Compare the generated image with the actual reference pixels and the confirmed brief before judging identity or geometry.

## Delivery failures

Metadata/byte counts, server-array tests or a browser preview never prove agent-visible pixels; affected iOS host behavior needs host testing. No actual image item means visually unverified: retain saved results/private view, stop automatic corrections and follow [failure policy](context-and-recovery.md#failures). Do not ask for generated-image re-upload, fetch alternate URLs, print/chunk base64 or buy another image. User-visible media/display failures are a separate [result-delivery](result-page-handoff.md#single-result) concern.
