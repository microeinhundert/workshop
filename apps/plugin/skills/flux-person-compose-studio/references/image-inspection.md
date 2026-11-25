# Deliver inspection pixels into the model context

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

After the code call, verify that an actual image item reached the model before making visual judgments or paid corrections. If only metadata arrives, state that inspection is unavailable and stop the verification loop. A successful byte retrieval, a browser-rendered preview, or a test of the server's content array does not prove that the ChatGPT iOS host forwarded an image into this conversation. Device-host behavior must be checked in the affected host.

## Saved reference pixels

compose_read preserves typed image blocks at imageContents, keyed exactly like its metadata-only images object. Use compose_read only when reference pixels are first/changed/missing in current context; use compose_draft_state for routine metadata/plan checks. For a necessary pixel read, use this block in the same code cell as that read. It accepts both full MCP and structured-only results and forwards every saved reference once, with imageSlots recording the exact emitted image order in the metadata. Do not also forward the native content array and duplicate the same images.

```javascript
const payload = result.structuredContent ?? result;
const slots = Object.keys(payload.images ?? {});
const blocks = payload.imageContents ?? {};
if (!payload.id || !payload.images || Object.keys(blocks).length !== slots.length || slots.some(slot => !blocks[slot] || blocks[slot].type !== 'image' || !blocks[slot].data)) {
  text({ referenceInspection: 'unavailable', reason: 'Saved reference pixels are missing. Stop preparation and automatic corrections; refresh the Studio connection.' });
} else {
  for (const slot of slots) image(blocks[slot]);
  text({ draftId: payload.id, imageSlots: slots, images: payload.images, referenceMap: payload.referenceMap, nextStage: payload.nextStage });
}
```

Do not print imageContents, the full read response, or base64. Empty saved images means the draft still needs its native upload step; never claim those references were inspected. For a read with saved images, missing/incomplete typed blocks is a connection/version failure, not a reason to ask for unchanged uploads. Compare the generated image with the actual reference pixels and the confirmed brief before judging identity or geometry.

## User-visible inline preview

The forwarded native image may also be rendered as the inline preview under [next-actions-and-results.md](next-actions-and-results.md). Show actual returned media rather than printing base64 or inventing a private URL. Keep model-visible inspection and user-visible rendering distinct; if the host cannot display the image, retain the full-image link and recovery/help actions. A display failure never triggers paid generation.
