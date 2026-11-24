# Studio result detail page — iOS-friendly handoff

## Primary action in chat

After `compose_result`, call `compose_inspect_image` with the same draft and request IDs for model-visible image content, then use the exact returned `result.viewUrl` for a **View composition** link. It opens the existing private Studio Site's HTML detail page with the stored image visible and a separate **Download <format>** button. The format must come from the actual image MIME. Keep inline chat image previews disabled.

When `GenUI.copy` is available, include the standard **Copy page link** button. It uses `GenUI.copy` with the same literal server-returned `viewUrl`. Do not send a new chat turn or claim that copying the link saved an image.

Use the complete inspected-result layout below; substitute actual values before rendering. For unavailable pixels use the visually-unverified template instead. Omit the Copy button when GenUI.copy is unavailable. Corrected group rows use their separate template and have no Copy button.

```jsx
{@body const viewUrl = "<actual returned result.viewUrl>"}
{@body const observedSummary = "<actual observed fit or remaining mismatch>"}
{@body const formatSummary = "<actual format, dimensions and size; omit unknown fields>"}
<box gap={3}>
  <box gap={1}>
    <text>Photos (done) · Mode (done) · Details (done) · Generate (done) · Result (done)</text>
    <text>Result · Inspected</text>
  </box>
  <text>Composition ready</text>
  <text>{observedSummary}</text>
  <text>{formatSummary}</text>
  <text><Link url={viewUrl} title="View composition"/></text>
  <button variant="outline" onClick={() => GenUI.copy(viewUrl)}>Copy page link</button>
</box>
```

Do not link the main chat action directly to the binary `downloadUrl` or expose the signed provider `fetch_url`. If the response omits `viewUrl`, obtain a fresh descriptor and report an outdated tool/backend mismatch if it remains absent; never manufacture a result URL.

## Hosted routes

- `GET /results/:draftId/:requestId`: authenticated HTML detail page with an image preview, actual format and size, and an explicit file-download button.
- `GET /image/:draftId/:requestId?view=&width=&version=`: authenticated resized preview with inline content disposition, used by the page's image element; its URL names the preview version, so the browser keeps it without revalidating.
- `GET /download/:draftId/:requestId`: existing authenticated file attachment with the actual image MIME and filename. Old download links remain valid. This is the button destination inside the detail page, not its main navigation target.

Each route uses signed-in draft ownership. The HTML uses the same-origin stored-image endpoint rather than a temporary BFL URL. Refreshing or opening it does not submit or poll a generation. Do not imply the page is public or promise access for another account.

## iPhone and iPad behavior

The primary link now opens an HTML preview page rather than a raw file attachment. Download remains a deliberate action from that page. Depending on the browser and OS, tapping Download may show a system download/share sheet. Mention Save Image or Save to Files only when offered. Touch-and-hold on the preview may expose native image actions; do not promise an unavailable Photos action or automatic save.

If an embedded browser still has trouble, the optional copied **page** link lets the user open the same private Studio page in Safari, subject to sign-in. Do not describe this fallback as a confirmed device-specific fix.

## Verification boundaries

Check authenticated page rendering, decoded preview-image dimensions, explicit download headers and bytes, private ownership isolation, stable historical results, and no generation submission when viewing/downloading. Real iOS ChatGPT web-view and save/share behavior require device testing; browser viewport checks alone do not establish them. Do not create a paid job just to test result delivery. Keep the existing provider-routing and generation-intent and idempotency rules from the main skill.
