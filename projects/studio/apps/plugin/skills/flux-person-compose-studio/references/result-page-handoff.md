# Result media and private-page handoff

## Single result

The result card of compose_result is the delivery of a single image ([chat cards](rich-chat-ui.md#chat-cards)); the rest of this section is the text delivery without a card. Use [response states](presentation-contract.md#response-states) for actions. Delivery order: supported composition stepper → **Composition ready** → actual authorized inline image, or **Inline preview is unavailable here** → actual format/dimensions/size, omitting unknown fields → **View full image** → state actions. Make no quality, fit or identity claim. Bind all media/actions to the exact saved generation.

Use a host-supported attachment/media reference actually returned by the tool. If GenUI cannot interleave it inside a box, place native media immediately adjacent to its text/action card in the same response. Never invent an image component, media ID or placeholder URL. Never force display with public/private asset exposure, base64, provider fetch URLs, re-upload, bulk chunking or a new generation.

Use exact `result.viewUrl`, obtained through `compose_result`, for **View full image**, not binary `downloadUrl` or signed provider `fetch_url`. If absent, refresh the descriptor and report an outdated tool/backend mismatch if still absent; never construct a URL. **Copy page link**, when the response state permits and `GenUI.copy` exists, copies that exact URL without a new turn or image-save claim. No Copy on groups/library links, connection/upload/error/product/progress/deletion screens, or where it displaces a required recovery action.

## Groups

A group's result card and the cards of its members' compose_result reads show the images; beside them write the group's heading, counts and link ([chat cards](rich-chat-ui.md#chat-cards)). Without a card, show actual Ready-member images in original member order, at most four text previews per page; **Show more previews** binds remaining saved-member cursor. Resolve every Ready member independently of this display limit. Failed/uncertain members have status/recovery only, never another member's image. Selecting a preview grants no repeat/paid intent. Group IDs are not valid single-image result/poll IDs; resolve members via [group management](group-generation.md#manage).

Keep group heading/counts and returned **View generation group** link; ordinary unchanged groups do not list every member page. Its ordinary page shows joined-order previews/progress, shared prompt and individual original downloads.

## Private routes and devices

- `/results/:draftId/:requestId`: authenticated HTML with stored image, actual format/size, separate **Download <format>** from actual MIME.
- `/image/:draftId/:requestId?view=&width=&version=`: authenticated same-origin resized inline preview, versioned for browser caching.
- `/download/:draftId/:requestId`: authenticated attachment with actual MIME/filename; the detail page, result cards and group items link it as `downloadUrl`, never as primary chat navigation.
- `/image/:draftId/:requestId/references/:imageNumber?view=&width=&version=` and `/download/:draftId/:requestId/references/:imageNumber`: authenticated preview/original of a submitted scene/person/optional reference, numbered by prompt tag; shown in the detail page References grid and prompt chips.

All require signed-in draft ownership; opening/refreshing pages neither submits nor polls. Do not promise public/cross-account access. Download may open an OS share/download sheet; mention Save Image/Files or touch-and-hold actions only when offered. A copied private page can be opened in Safari subject to sign-in, not a confirmed device fix.

Verify authenticated HTML, decoded preview dimensions, download headers/bytes, ownership isolation, historical stability and no generation from viewing/downloading using existing images. Real ChatGPT iOS web-view/save/share behavior requires device testing; viewport tests are insufficient.
