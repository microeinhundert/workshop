# Image pixels

Pictures reach you two ways: as images the draft card shares into the conversation (the saved references), and as images of a tool result (compose_read for the saved references, snapshot_inspect for snapshot candidates). Both tools are ordinary tool calls whose structured result is metadata only: stored IDs, dimensions and sizes, never bytes. There is nothing to forward, decode or print.

## Saved reference pixels

The draft card puts the saved references into the conversation as images. After a photo is saved from the card, after a snapshot or web image is attached, and after compose_read, the card shares the draft's scene and person, and they reach you with the next message as images under a line of this form: `FLUX Person Compose Studio draft <id>: the images are its saved references, in this order: scene, person.` Those images are the reference pixels; use the newest set for the draft you are working on.

compose_read also returns one image per saved reference, each a preview of at most 1280 pixels on its longer side, in the order of the keys of `images` in its structured result; `images` reports each reference's stored width and height. A host may not show you those; the card's images are the ones to rely on. Select pixel reads using [state-read rules](context-and-recovery.md#state-reads): no read while the card's images of the current references are in the conversation, one read when they are not, and again only after a reference changed. Empty `images` means the draft still needs its photo upload; never claim those references were seen. Plan the caption, boxes, poses and hair from the actual reference pixels and the confirmed brief.

## Delivery failures

Judge pixels only from an image you actually see; metadata, byte counts and dimensions are not pixels. When the references are saved but you see no image of them, neither from a card nor in the result of compose_read:

- Call compose_read once. Its card shares the references again, and they arrive with the next message, not in this turn.
- If you still see none, say in one sentence that the photos are saved and that you need one more message to see them, ask the user to send "continue", and end the turn. The mode and every answer stay as they are. On that next message go on from the draft without asking anything again.
- Never show a Needs attention or blocked state for this, never say Studio is broken or the connection lost, and never ask the user to refresh, reconnect, start a new chat or upload unchanged photos again. Do not fetch another URL, print or request base64, or buy another image.
- A snapshot_inspect that shows no image: say so once and choose from the candidates' metadata and the user's words, or let the user pick from the snapshot_preview card ([snapshot scenes](snapshot-scenes.md)).

A tool call that fails with an error follows [failure policy](context-and-recovery.md#failures) instead.
