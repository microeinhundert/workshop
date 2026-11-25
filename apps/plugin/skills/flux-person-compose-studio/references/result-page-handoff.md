# Studio result detail page — iOS-friendly handoff

## Primary action in chat

After `compose_result`, call `compose_inspect_image` with the same draft and request IDs for model-visible image content, then use the exact returned `result.viewUrl` for a **View full image** link. It opens the existing private Studio Site's HTML detail page with the stored image visible and a separate **Download <format>** button. The format must come from the actual image MIME. Show the authorized native preview directly in chat using [next-actions-and-results.md](next-actions-and-results.md) alongside the rich result card; retain this private page as the full-image fallback.

Use the deterministic result action order: **View full image**, **Make changes**, then **Copy page link** when GenUI.copy is available, otherwise **Start new draft**. It uses `GenUI.copy` with the same literal server-returned `viewUrl`. Do not send a new chat turn or claim that copying the link saved an image.

Use the inspected-result body below; prepend the actual native segmented stepper from rich-chat-ui.md with all six segments completed and visible labels disabled, using the host-provided schema. If unsupported, omit the stepper without substituting characters. Substitute actual values before rendering. For unavailable pixels use the visually-unverified template instead. Replace Copy with the bound Start new draft action when GenUI.copy is unavailable. Render actual returned native image content adjacent to this text/action shell; do not add a placeholder image URL or invent an image component. Corrected group rows use their separate template and have no Copy button.

```jsx
{@body const viewUrl = "<actual returned result.viewUrl>"}
{@body const menuId = "<actual immutable result action menu ID>"}
{@body const observedSummary = "<actual observed fit or remaining mismatch>"}
{@body const formatSummary = "<actual format, dimensions and size; omit unknown fields>"}
<box gap={3}>
  <text>Composition ready</text>
  <text>{observedSummary}</text>
  <text>{formatSummary}</text>
  <text><Link url={viewUrl} title="View full image"/></text>
  <button block onClick={() => GenUI.issueNewTurn("FLUX ui: action=choose_revision; menu="+menuId)}>Make changes</button>
  <button variant="outline" onClick={() => GenUI.copy(viewUrl)}>Copy page link</button>
</box>
```

Do not link the main chat action directly to the binary `downloadUrl` or expose the signed provider `fetch_url`. If the response omits `viewUrl`, obtain a fresh descriptor and report an outdated tool/backend mismatch if it remains absent; never manufacture a result URL.

## Hosted routes

- `GET /results/:draftId/:requestId`: authenticated HTML detail page with an image preview, actual format and size, and an explicit file-download button.
- `GET /image/:draftId/:requestId?view=&width=&version=`: authenticated resized preview with inline content disposition, used by the page's image element; its URL names the preview version, so the browser keeps it without revalidating.
- `GET /download/:draftId/:requestId`: existing authenticated file attachment with the actual image MIME and filename. Old download links remain valid. This is the button destination inside the detail page, not its main navigation target.
- `GET /image/:draftId/:requestId/references/:imageNumber?view=&width=&version=` and `GET /download/:draftId/:requestId/references/:imageNumber`: authenticated preview and original attachment of one reference image (scene, person or additional reference) the generation was submitted with, numbered as in its prompt tags; the detail page shows them in its References grid and as chips in the prompt.

Each route uses signed-in draft ownership. The HTML uses the same-origin stored-image endpoint rather than a temporary BFL URL. Refreshing or opening it does not submit or poll a generation. Do not imply the page is public or promise access for another account.

## iPhone and iPad behavior

The primary link now opens an HTML preview page rather than a raw file attachment. Download remains a deliberate action from that page. Depending on the browser and OS, tapping Download may show a system download/share sheet. Mention Save Image or Save to Files only when offered. Touch-and-hold on the preview may expose native image actions; do not promise an unavailable Photos action or automatic save.

If an embedded browser still has trouble, the optional copied **page** link lets the user open the same private Studio page in Safari, subject to sign-in. Do not describe this fallback as a confirmed device-specific fix.

## Verification boundaries

Check authenticated page rendering, decoded preview-image dimensions, explicit download headers and bytes, private ownership isolation, stable historical results, and no generation submission when viewing/downloading. Real iOS ChatGPT web-view and save/share behavior require device testing; browser viewport checks alone do not establish them. Do not create a paid job just to test result delivery. Keep the existing provider-routing and generation-intent and idempotency rules from the main skill.
