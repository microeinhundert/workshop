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

For `compose_read`, forward each native image block through the image helper before summarizing the reference metadata. Do not discard image blocks by returning only `structuredContent`. Compare the generated image with those actual reference pixels and the confirmed brief.

## User-visible inline preview

The forwarded native image may also be rendered as the inline preview under [next-actions-and-results.md](next-actions-and-results.md). Show actual returned media rather than printing base64 or inventing a private URL. Keep model-visible inspection and user-visible rendering distinct; if the host cannot display the image, retain the full-image link and recovery/help actions. A display failure never triggers paid generation.
