# Result media and private-page handoff

## Single result

Use [result inspection](image-inspection.md#result-inspection) for model-visible pixels and [response states](presentation-contract.md#response-states) for headings/actions. Delivery order: supported composition stepper → status/title → actual authorized inline image → one concise observed-fit/mismatch summary → actual format/dimensions/size, omitting unknown fields → state actions. Bind all media/actions to the exact saved generation.

Use returned native image content forwarded through `image(...)`, or a host-supported attachment/media reference actually returned by the tool. If GenUI cannot interleave it inside a box, place native media immediately adjacent to its text/action card in the same response. Never invent an image component, media ID or placeholder URL. Model-visible pixels and user-visible rendering are separate observations: lack of inline display retains inspected findings; missing model pixels means unverified. Apply those distinct states, not an inspection retry solely for display. Never force display with public/private asset exposure, base64, provider fetch URLs, re-upload, bulk chunking or a new generation.

Use exact `result.viewUrl`, obtained through `compose_result`, for **View full image**, not binary `downloadUrl` or signed provider `fetch_url`. If absent, refresh the descriptor and report an outdated tool/backend mismatch if still absent; never construct a URL. **Copy page link**, when the response state permits and `GenUI.copy` exists, copies that exact URL without a new turn or image-save claim. No Copy on groups/library/corrected-child links, connection/upload/error/product/progress/deletion screens, or where it displaces a required recovery action.

## Groups

Show actual Ready-member images in original member order, at most four user-facing preview cards per page. **Show more previews** binds remaining saved-member cursor. Inspect all workflow-required members independently of this display limit. Failed/uncertain members have status/recovery only, never another member's image. Selecting a preview grants no repeat/paid intent. Group IDs are not valid single-image inspect/result/poll IDs; resolve members via [group management](group-generation.md#manage).

Keep group heading/counts and returned **View generation group** link; ordinary unchanged groups do not list every member page. For correction children append one compact row per corrected original member, original order: **Image {original member number}: {verified fit OR observed mismatch OR visually unverified}**, plus **View best version** to that member's best inspected saved child, otherwise explicitly unverified saved child. Record original→selected-child IDs; never borrow another member's child. If original is better link it with **Original retained**. These required child links are exempt from the global action limit; do not claim the group page includes children absent from actual membership. Its ordinary page shows joined-order previews/progress, shared prompt and individual original downloads.

## Private routes and devices

- `/results/:draftId/:requestId`: authenticated HTML with stored image, actual format/size, separate **Download <format>** from actual MIME.
- `/image/:draftId/:requestId?view=&width=&version=`: authenticated same-origin resized inline preview, versioned for browser caching.
- `/download/:draftId/:requestId`: authenticated attachment with actual MIME/filename; the detail page, result cards and group items link it as `downloadUrl`, never as primary chat navigation.
- `/image/:draftId/:requestId/references/:imageNumber?view=&width=&version=` and `/download/:draftId/:requestId/references/:imageNumber`: authenticated preview/original of a submitted scene/person/optional reference, numbered by prompt tag; shown in the detail page References grid and prompt chips.

All require signed-in draft ownership; opening/refreshing pages neither submits nor polls. Do not promise public/cross-account access. Download may open an OS share/download sheet; mention Save Image/Files or touch-and-hold actions only when offered. A copied private page can be opened in Safari subject to sign-in, not a confirmed device fix.

Verify authenticated HTML, decoded preview dimensions, download headers/bytes, ownership isolation, historical stability and no generation from viewing/downloading using existing images. Real ChatGPT iOS web-view/save/share behavior requires device testing; viewport tests are insufficient.
