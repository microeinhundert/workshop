# Image pixels

Two tools show you pictures: compose_read (the saved references) and snapshot_inspect (snapshot candidates). Call each as an ordinary tool call. Its pictures arrive as images of the tool result, and its structured result is metadata only: stored IDs, dimensions and sizes, never bytes. There is nothing to forward, decode or print.

## Saved reference pixels

compose_read returns one image per saved reference, each a preview of at most 1280 pixels on its longer side, in the order of the keys of `images` in its structured result; `images` reports each reference's stored width and height. Select pixel reads using [state-read rules](context-and-recovery.md#state-reads): one read once both required photos are saved, and again only after a reference changed. Empty `images` means the draft still needs its photo upload; never claim those references were seen. Plan the caption, boxes, poses and hair from the actual reference pixels and the confirmed brief.

## Delivery failures

Judge pixels only from an image you actually see in the tool result; metadata, byte counts and dimensions are not pixels. When a compose_read or snapshot_inspect succeeds but shows you no image:

- Say once, in one sentence, that the picture could not be seen in this chat. The Studio connection is working: do not report it as lost, and do not ask the user to refresh, reconnect or start a new chat.
- Continue the workflow from the draft's metadata, the user's words and the choices made.
- Retry the same read once at most. Do not ask for a re-upload of unchanged photos, fetch another URL, print or request base64, or buy another image.

A tool call that fails with an error follows [failure policy](context-and-recovery.md#failures) instead.
