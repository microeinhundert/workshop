# FLUX Person Compose

Private BFL backend for the conversational ChatGPT plugin. The creative workflow
runs in chat; the private website manages the connection, generation library, group details and original downloads.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the general architecture rules: layer boundaries, ports, runtime and boundary invariants.

## Source layout

| Path                    | Purpose                                                                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`              | Worker entry, dependency wiring, HTTP, MCP and RPC transports, browser entry points                                                                                                                                                                   |
| `src/features/<slice>/` | `connections`, `drafts`, `generations`, `results`: `model`, `lib`, `api` and `ui` (`drafts` has no `ui`)                                                                                                                                              |
| `src/shared/`           | The lowest layer: identity, image schemas and failures (`model`), kernel (`lib`), storage and HTTP adapters (`api`), route map (`routes`), the Studio shell (`ui`) and the pages' RPC contract with its seeded queries and browser client (`rpc`)     |
| `scripts/`              | The `studio-db` operator command and its helpers                                                                                                                                                                                                      |
| `tooling/`              | What `vite.config.ts` and the tests import: the Oxlint configuration with the Site's exemptions, the Site's Oxlint rule (the `site` plugin), the architecture it enforces, the test-layout rule and the esbuild runner of the dependency-graph checks |
| `tests/`                | Vite+ suites mirroring `src/` and `tooling/` paths; typed fixtures in `tests/helpers/`; `tests/visual/` holds the screenshots and performance budget `browser-tests capture` takes                                                                    |
| `.openai/hosting.json`  | Hosting identity and storage bindings; no secret values                                                                                                                                                                                               |

The Site builds on workspace packages in [`../../packages/`](../../packages/): [`@studio/ui`](../../packages/ui/README.md) (the design system and the Effect UI primitives) and [`@studio/icons`](../../packages/icons/README.md) (the icons) are bundled into the Worker; [`@studio/vite-plugins`](../../packages/vite-plugins/README.md), [`@studio/sites-vite-plugin`](../../packages/sites-vite-plugin/README.md), [`@studio/architecture-lint`](../../packages/architecture-lint/README.md), [`@studio/oxlint-config`](../../packages/oxlint-config/README.md), [`@studio/typescript-config`](../../packages/typescript-config/) and [`@studio/test-kit`](../../packages/test-kit/README.md) build, lint and test it.

Layers depend only downward: `@studio/ui` and `@studio/icons` → `shared` → `connections` → `drafts` → `generations` → `results` → `app`. Lint enforces the order and the `#src/` subpath imports. See [CONVENTIONS.md](CONVENTIONS.md) for the code rules and [ARCHITECTURE.md](ARCHITECTURE.md) for ports and runtime boundaries.

`dist/` is generated build output; `src/app/worker.ts` is the Worker entry. Effect (`effect/http` included), Effect UI, the image codecs and the compiled browser assets are bundled into `dist/server/index.js`, so deployment needs no runtime package installation.

The runtime uses Effect 4.1.6, first-party `effect/http`, `effect/rpc`, `effect/reactivity`, `Schema`, `Result`, `Context.Service` and `Layer`, with strict TypeScript 7. `effect/http` owns routing, middleware and native actions; Effect UI owns server rendering, hydration and page routing in the browser.

## Development

The toolchain is [Vite+](https://viteplus.dev) (`vp`): Oxfmt formats, type-aware Oxlint lints and type checks, and Vitest runs the tests. The workspace requires Node.js `>=26` (the root `package.json`'s `devEngines`; the package itself declares `^22.18 || ^24.11 || >=26`); the repository root's `.node-version` pins the version CI and Turborepo use.

The Site is a package of the repository's npm workspace: `npm install` runs in the repository root, which holds the one `package-lock.json` and `node_modules/`. [Turborepo](../../turbo.json) runs the tasks with their dependencies and caches their results; this package's own tasks are in [`turbo.json`](turbo.json). Run them from this directory, where `turbo` scopes itself to the Site:

```sh
npm run check                     # turbo: format check, lint, type check, build, then the full test suite
npx turbo run lint                # css:types, then lint and the type check of each file's own project
npx turbo run typecheck           # css:types, then effect-tsgo tsc on tsconfig.app.json and tsconfig.node.json
npx turbo run test                # css:types and build, then every suite
npx turbo run test:artifact       # css:types and build, then only the artifact suite
npx turbo run build               # css:types, then vp build: dist/server/index.js and dist/.openai/hosting.json
npm run fmt                       # format everything
npm run dev                       # vp dev: the Worker in workerd with local R2 and D1 and emulated sign-in
npm run db -- migrate             # studio-db: apply pending schema migrations (--target local|hosted, default local)
npm run db -- status              # studio-db: list applied and pending schema migrations
```

A task whose inputs did not change replays its logs and outputs from the cache in `.turbo/cache` of the repository root. The package scripts (`npm run lint`, `npm test`, …) run only their own command: `npm test` does not build first, so `tests/app/worker.artifact.test.ts` reads whatever `dist/` holds.

`tsconfig.app.json` checks the Worker and browser sources without Node types (it extends `@studio/typescript-config/worker.json`); `tsconfig.node.json` covers tests, scripts, tooling, configuration and the `studio:assets` declaration `src/app/assets.d.ts` (`@studio/typescript-config/node.json`). Both presets extend the shared `base.json` in [`packages/typescript-config/`](../../packages/typescript-config/); `tsconfig.json` only references the two.

Lint runs `SITE_LINT` (`tooling/lint/oxlint.ts`): the shared preset and house rules of the workspace package [`@studio/oxlint-config`](../../packages/oxlint-config/README.md), the Site's own rule `site/hexagonal-architecture` (`tooling/lint/site-plugin.ts`) and the Site's exemptions.

### Signing in locally

In production the ChatGPT Sites platform signs people in. Under `npm run dev`, `@studio/sites-vite-plugin` emulates it with one local account, Seedy (`seedy@sites.test`); the dev server prints `Sites local sign-in: seedy@sites.test` when it starts. To sign in:

1. In `apps/site/`, copy `.env.example` to `.env` and set `CREDENTIAL_ENCRYPTION_KEY` to a hex AES key (for example `openssl rand -hex 32`) and `MIGRATION_TOKEN` to any string.
2. Run `npm run dev`, then, in a second terminal, `npm run db -- migrate`: until the schema is applied every page answers 503. The command addresses `http://localhost:5173`; when the dev server took another port, set `STUDIO_LOCAL_URL` to the URL it prints.
3. Open `/signin-with-chatgpt?return_to=/` on the `Local:` URL the dev server prints, by default `http://localhost:5173/signin-with-chatgpt?return_to=/`. It sets the `__sites_local_auth` cookie and redirects to `return_to`, and from then on the Site sees Seedy's identity.
4. Open `/signout-with-chatgpt` to sign out again.

Only requests from this machine to a loopback host (`localhost`, `127.0.0.1`, `::1`) can sign in; any other request to a sign-in path gets `403`. `/callback`, where the platform completes a real sign-in, answers `501` locally. To work with images, connect a BFL API key through `/connect` once signed in. The [`@studio/sites-vite-plugin` README](../../packages/sites-vite-plugin/README.md#local-sign-in) describes the emulation in full.

### Running with seed data

`npm run browser-tests -- serve`, run in `apps/browser-tests/`, starts the dev server with seeded state and needs no `.env`: it sets its own encryption key and migration token, migrates the database and answers every outbound request with a fake BFL, so generations finish without spending credits. `--scenario` takes a JSON list of builders, run in order after the local storage (`.wrangler/state`) is emptied:

```sh
npm run browser-tests -- serve --scenario '[{"builder":"completed-generations","count":3}]'
npm run browser-tests -- serve --scenario '[{"builder":"completed-generations","count":2},{"builder":"failed-generation"}]'
npm run browser-tests -- serve --scenario '[{"builder":"group-in-progress","size":4}]' --bfl-behaviour failed
```

The builders are `connected-key`, `empty-library`, `completed-generations` (`count` 1 to 6), `group-in-progress` (`size` 2 to 6) and `failed-generation`; the [browser-tests README](../browser-tests/README.md#seeding) describes each. The command prints the sign-in URL (by default `http://localhost:5173/signin-with-chatgpt?return_to=/connect`); any key of at least 8 characters connects. `--bfl-behaviour` decides how new generations end (`success` by default) and `--port` moves the dev server. Without `--scenario` the state of the last run stays. Keep using `serve` for seeded state: `npm run dev` reads the key of your `.env`, which cannot decrypt the key the seeding connected.

## Tests

`npx turbo run test` rebuilds the Worker when its inputs changed and runs every suite with `vp test`. Most suites import the Worker from source; a Vite plugin supplies the compiled browser assets through the `studio:assets` module. The artifact suite checks the built `dist/` output. Each test creates fresh storage and provider fixtures, mocks restore automatically, and no test contacts BFL or production storage.

`npm run dev` needs no prior build. It runs the Worker in workerd through `@cloudflare/vite-plugin`, with a local R2 bucket and D1 database persisted in the untracked `.wrangler/` directory; it cannot access production images, records or saved credentials. Its pages answer 503 until `npm run db -- migrate` has applied the schema. Open `/signin-with-chatgpt?return_to=/` to sign in as the emulated local user ([Signing in locally](#signing-in-locally)); `npm run browser-tests -- serve` in `apps/browser-tests/` starts it with seeded state instead ([Running with seed data](#running-with-seed-data)). Local secrets such as `CREDENTIAL_ENCRYPTION_KEY` and `MIGRATION_TOKEN` go in an untracked `.env` copied from `.env.example`; `npm run db` reads the same file. Production publication goes through ChatGPT Sites with a checkout of this subtree prepared by the repository's `@studio/sites-checkout` (`node packages/sites-checkout/src/app/cli.ts <checkout>`); see [Installing into ChatGPT](../../README.md#installing-into-chatgpt).

`npm run dev` also runs the [Effect UI DevTools](https://github.com/Effect-TS/ui) (`studioDevTools` of `@studio/vite-plugins`, wired in `vite.config.ts`). A pill at the bottom right of every hydrated page opens the overlay, which records the app's messages, state and instances. The DevTools server at `http://127.0.0.1:4774` serves the same data to agents over MCP (`/mcp`, the `effect-ui-devtools` server of the repository's `.mcp.json` and `.codex/config.toml`), including dispatching messages. When it cannot bind its port, because another checkout's dev server holds it, `npm run dev` fails instead of starting with pages that would report to the other server. In that run the page policy (`src/app/http/page-csp-policy.ts`) adds the server to `connect-src`, `data:` to `img-src`, and replaces the style nonce with `'self' 'unsafe-inline'`, because the overlay writes inline styles into its frame. `STUDIO_DEVTOOLS=false npm run dev` turns them off, as browser testing does (`0`, `no`, `n` and `off` also do). `vp build` folds every DevTools branch away (`import.meta.env.STUDIO_DEVTOOLS` is `'false'`), so the deployed Worker and browser bundle carry neither the package nor the relaxed policy.

`STUDIO_CLOCK_START=<ISO 8601 instant> npm run dev` starts the Worker's clock at that instant, from where it advances in real time (`studioClock` of `@studio/vite-plugins`, read by `devClockLayer` of `src/app/dev-clock.ts`); browser testing's runs set it so the dates they seed read the same on every day. `vp build` ignores it, so the deployed Worker always runs on the real clock.

## Effect UI frontend

The frontend is Effect UI (`@effect/ui`, `@effect/ui-kit`), with no React, React Router or JSX.
`#src/shared/model/routes/` holds the typed URL contract of the Worker as Effect UI `Route` unions (`studio-route.ts` for the
pages, `file-route.ts`, `asset-route.ts`, ... for the other paths); `src/app/http/studio-router.ts` maps requests to `effect/http` controllers backed directly by
Effect use cases, and the page controllers render the pages with Effect UI's `HtmlServer.renderToHtml`. Library,
groups, group, connection and result pages arrive with their saved data already rendered.

The connection forms are the only native forms: they post to the server without JavaScript and call the `Connect` and
`Disconnect` RPCs with it. Deletions, stars (`Favorite`, `Unfavorite`) and group refreshes call the RPCs. Every POST checks
same-origin CSRF and authenticated ownership before its use case runs. Successful
mutations redirect to a safe GET; form errors render actionable private HTML.
The page hydrates from the state the server rendered, and Effect UI's browser `Router` then navigates between pages in
place while the dock stays put, moving focus and announcing the new page once the navigation settles. Elements enter
and move with `Motion` of `@studio/ui`, on Web Animations springs, and stylesheet transitions run on the spring timings
of the design tokens; readers who prefer reduced motion get no animation. Pagination uses
ordinary cursor URLs, so Older works without JavaScript. Dates use UTC consistently across server and browser.

The group page follows its group over RPC: a status query the server settles and a
progress query that polls already-submitted members. It never submits queued
work. The page's commands and queries run on the app's fibers. `pagehide` stops the app,
which interrupts the polling; back/forward cache restoration reloads the page for
fresh saved state. Script and style nonces share one CSP value.
Prompts are rendered as escaped text; credentials are never serialized
into the shipped state. Versioned assets use immutable caching; unversioned assets
are not cached and unknown versions return 404.

## Runtime configuration

Set `CREDENTIAL_ENCRYPTION_KEY` and `MIGRATION_TOKEN` through the hosted secret settings. BFL API keys
are entered privately through `/connect`, verified with BFL, and stored encrypted
per user in D1. Records (drafts, generations, groups, preview dimensions, sealed keys) live in the D1 database
`DB`; R2 (`BUCKET`) holds only uploaded images, results and previews. `MIGRATION_TOKEN` admits the `studio-db` CLI to
`/admin/migrate` and `/admin/migrations`; without it (or with an empty value) those endpoints answer 404, and with surrounding whitespace, which no request header can match, 500. Do not place credentials in source, hosting manifests, logs or prompts.

`compose_draft_state({draftId})` returns the owned draft's saved state and reference metadata without fetching or returning image bytes. Use it for routine state checks after references have been inspected; it preserves answers, prompt/layout, nextStage, awaiting, lastJob and correction lineage. It does not mutate or submit work. `compose_read` remains the pixel-bearing read for initial, changed or missing visual context.

`compose_read` returns saved reference metadata in `images` and typed MCP image blocks in
`imageContents`, keyed by the same slots. The blocks are previews, never the stored originals: `BoundedReferencePreview`
(`features/drafts/api/bounded-reference-preview.ts`) scales each reference to at most 1280 pixels on its longer side as
a JPEG 80, and delivers one that already fits and is at most 256 KiB unchanged, while `images` keeps the stored size.
A preview keeps the reference's ICC profile and is cached beside its image under `image-previews/<imageId>/v1/agent-1280`
(`REFERENCE_PREVIEW_KEY`), so only the first read of a reference renders it.
Tool schemas define the shapes many fields share once: `StageOptionSchema`, its crop, `ImageReferenceSchema`,
`BoundingBoxSchema` and `GenerationRefSchema` carry an `identifier`, so every published input and output schema
references them under `$defs` (`jsonSchemaOf` in `app/mcp/content-tool.ts` for the content tools, the Effect MCP server
for the others) and does not repeat them per field. A named shape that is a tool's whole input, such as the generation
reference, is written out at the root, which MCP requires to be an object. Native image content is also returned. The plugin
forwards those typed blocks to the host image sink even when code receives structured content
only; ordinary text summaries exclude image bytes. Both paths enforce draft ownership.
`compose_edit` exposes `purpose` (`correction` or `user_edit`); verification-mode sources
require it. Clients with an outdated edit schema must refresh their connection before editing
such a version. The MCP server advertises version 1.0.3.

Completed results include a private `result.viewUrl` pointing to
`/results/:draftId/:requestId`, a full-screen Studio page that shows the image in the
viewer, with its star, its details (download link, facts, prompt, reference images and layout boxes) and deletion. `/image/:draftId/:requestId` serves a private, optimized
preview inline; `/download/:draftId/:requestId` remains the binary download. All
three routes enforce the signed-in user's draft ownership. Opening a result page
uses stored metadata and never submits or polls a BFL generation.

The details show the prompt without the layout line it ends with (`splitPromptLayout` of
`features/drafts/model/flux-prompt-layout.ts`) and every `ref_image_N` tag it cites, bare or in
angle brackets, as a chip of that reference's thumbnail and label, and every `<id>` of a layout row
as a chip of the row's number and id that links to the row (`promptSegments`). Below it, a
References grid shows the scene, the person and every additional reference the generation was
submitted with, each with an icon button that downloads its original, and a Layout section draws
every target box on the generated image as a thin rounded outline in its own hue, its number on
a fixed-size tag set into the box's top-left corner and moved along its top edge when an earlier
box's tag holds the corner, in the order of the prompt (`layoutMarks` of `features/results/model/layout-marks.ts`), then lists the
rows with the same number, their description, and below it their id and the reference they take
their element from. A
preview that cannot be loaded shows a crossed-out picture on a dim red ground, labelled "Preview
unavailable" where a person looks at the image (`PreviewImage`). A generation
keeps its references in its saved `input`, which pins each image by id; an upload is written once
under a fresh id in `images/` and never replaced, so the references outlive later edits to the
draft. `/image/:draftId/:requestId/references/:imageNumber` serves a reference's preview, rendered
once and cached under `image-previews/`, and `/download/:draftId/:requestId/references/:imageNumber`
its original as an attachment; both check access to the generation first (`ReferenceService`).

Chat attachment downloads accept HTTPS subdomains of `blob.core.windows.net` in
addition to the existing OpenAI file hosts. The hostname suffix includes a leading
dot to reject deceptive lookalikes; credentials, custom ports, fragments and
redirects remain blocked.

`compose_attach_image_url({draftId, role, imageUrl, referenceKey?, purpose?})` attaches an image ChatGPT can
link but the user did not upload, such as one found on the web, to the same slots as `compose_attach_image`. Only
plain public HTTPS URLs are fetched (`#src/features/drafts/api/web-image-url-policy.ts`): credentials, custom
ports, IP-address hosts and single-label or local hosts (`.localhost`, `.local`, `.internal`, `.home.arpa`,
`.lan`) are refused as `ATTACHMENT_URL_UNSUPPORTED`. Up to three redirects are followed, each target checked by
the same policy before it is requested (`#src/features/drafts/api/web-image-redirects.ts`). The download shares
the chat attachment's 9 MiB limit, timeout, image validation and upright JPEG storage.

Attachments open with every stable purejsimage codec (`allCodecs`: JPEG, PNG, GIF,
WebP, AVIF, TIFF, BMP, JPEG XL, JPEG 2000, HDR, ICO, Netpbm, QOI, TGA) and its
experimental HEIC/HEIF codec (`#src/shared/api/opened-image.ts`); HEIC commonly
carries HEVC/H.265 content that may be subject to third-party patent rights. The
first frame, page or primary image is checked against the 256×256 to 16 megapixel
size limits and stored as an upright JPEG (`#src/features/drafts/api/upload-normalization.ts`).

`/library` (also `/`) is the private library: an edge-to-edge grid of every
image, group members included, sectioned by day, in pages of 50 (`ListImages`).
Pressing a tile opens the viewer over the grid, where a swipe moves through the
page's images. The image in view stays in view when a repeat adds an image or
another image leaves the list; a deleted image gives way to the next one
(`viewerPosition` of `features/results/model/viewer-place.ts`). While the viewer is open the address names the shown image (`?image=<key>`),
replaced without a new history entry on opening and every swipe and cleared on closing,
so the image can be shared or reloaded and Back leaves the page as before
(`Router.patchSearch` of Effect UI); the arrows scroll in
place without adding history entries. Without JavaScript a tile links to its result page. Generating
and failed images keep their tiles, marked with their state. `/groups` shows a folder
per generation group (`ListGroups`); a folder opens the group page, whose images
open in the same viewer. Deleting from the viewer or a group page opens a
confirmation dialog.

Any generation, group members included, can be starred as a favorite from the
viewer's action bar; the star shows the choice at once and reverts with the reason
when the `Favorite` or `Unfavorite` RPC fails. `/library?filter=favorites` (the
library's Favorites switch) lists only favorites, newest favorite first, in pages of
50 (`ListFavorites`). Deleting a generation clears its favorite. Favorites are site-only: no MCP
tool reads or changes them.

`ListImages` lists every live generation on its own, group members included and group records left out, each with
its favorite state; `ListGroups` lists only the groups, each with the projection of its members. Both are site-only
and page newest first.

MCP operations:

- `compose_generations({cursor?})`: paginated generation summaries and private
  preview links, with `nextCursor` for subsequent pages (absent on the last page).
- `compose_delete_generation({draftId,requestId})`: deletes that generation's
  saved result and removes it from the library and history. It preserves drafts, reference
  photos and existing follow-up drafts. It does not cancel a provider job or refund
  a charge. The operation is idempotent and scoped to the authenticated owner.

Deletion purges prompt/provider metadata and retains only a minimal Deleted marker
with draft/request IDs and deletion time. This prevents a reused request ID from
creating another paid submission. Conditional job writes stop concurrent polls
from overwriting the marker; a late result download is purged. A failed image purge
can be retried with the same deletion arguments.

`compose_poll({draftId,requestId,waitSeconds?})` supports automatic completion
tracking. `waitSeconds` is an optional integer from 0 to 20; omitted means 0, a
single check. A waiting call checks the same saved BFL job
at a two-second cadence until completion, a terminal state, or the wait window
expires. Pending responses are compact and include
`polling.continuePolling` and, while polling should continue, `polling.retryAfterSeconds`; ChatGPT continues the
same request automatically in its active turn and delivers the result viewer link
when Ready. It never resubmits a paid generation to poll or recover status.

Waits are awaited and bounded inside the hosted request, not detached background
work. Provider checks use the remaining wait budget for their timeout; downloading
and caching a finished image can require additional transfer time. Polling stops
on failures or a deleted job. No proactive completion message is promised after
the host stops the assistant turn or the user closes the conversation.

Application services are split by workflow under each slice's `lib/`, with
`StudioService` (`src/app/lib/studio-service.ts`) keeping the existing API entry point. Browser components and styles
live in each slice's `ui/` and in `@studio/ui`. `studioAssets` of `@studio/vite-plugins` compiles the minified
`document` and `hydrate` entries with shared runtime chunks and one content-hashed stylesheet through Vite and embeds them in the Worker;
`npm run dev` recompiles them after every edit of a module they were built from, in the Site or in a workspace package, and after a failed build after any edit of a script or stylesheet. `/assets/hydrate.js?v=<hash>`
hydrates the pages Effect UI renders (`src/app/ui/hydrate-entry.ts`: it imports the hydrating program, `src/app/ui/studio-hydrate.ts`, from a chunk of its own, so the browser paints the server's HTML before it compiles the app, logs a failure with its cause, and `watchPageLifecycle` of
`src/app/ui/page-lifecycle.ts` stops the app on `pagehide` and reloads a page restored from the back/forward cache), and the chunks and the stylesheet
are served by their content-hashed names under `/assets/<file>`.

Version detail pages show the generation prompt below the image. New jobs save the
exact assembled BFL prompt before submission. This text stays with that generation
when the draft is edited and is not repeated in normal tool responses. A generation
without a saved prompt shows an unavailable state. Prompt text is
HTML-escaped and remains behind the existing owner-only result access checks.

Follow-up versions use prompt revision rather than the generated output as an image
input. `compose_edit` copies the selected generation’s saved caption, layout and
confirmed questionnaire answers into a child draft, reusing the original uploaded scene and person.
Its `instruction` is saved as the draft's `revisionInstruction`; `revisionPending` blocks
submission until `compose_update` saves the complete revised prompt. Update all
relevant layout descriptions and bounds against the original scene as needed.
Generation snapshots retain the confirmed answers and reference provenance for later revisions.
Preparing a revision never
reads/copies result pixels or submits a paid generation.

The questionnaire follows the stage catalog (`STAGE_CATALOG` in
`src/features/drafts/model/stage-catalog.ts`), which `compose_stage_catalog` publishes: the scene and
person uploads, the choice stages in order (`target` only after a `replace` operation, `placement` only after
`add`, `hairDrape` only after a hairstyle with `hasLongVisibleHair`), the optional `lighting` and `groupCount`
stages and the final `reviewAndGenerate`. `compose_update({draftId, answers})` confirms the selected option of a
stage under its stage ID; each answer has the shape `{id, label, details?, crop?}` with the fields its stage adds
(`STAGE_ANSWER_FIELDS` in `stage-answers.ts`). An unknown stage, a malformed option or a client-set `nextStage` is
refused as invalid parameters; an answer before the stages that precede it, an answer to a stage whose condition
does not hold or a crop of an unattached image fails with a `ValidationError`. Every draft view and overview entry
reports `nextStage`, derived from the catalog, the attached images and the answers; answers to a stage that an
earlier change made inapplicable are dropped.

Optional user-requested images use the native `compose_attach_image` (or, for a
linked web image, `compose_attach_image_url`) operation with `role:"reference"`, a stable `referenceKey` (such as `outfit`) and a
required `purpose`. Scene and person retain image positions 1 and 2; up to eight
optional images follow in insertion order, matching BFL’s ten-reference limit
(https://docs.bfl.ai/flux_3/flux3_image_overview). `referenceMap` returned on draft
reads/writes maps every image key/purpose to its prompt tag and one-based image
number. `compose_read` includes the optional image contents for inspection.
Reusing a key replaces that image in place. `compose_remove_reference` detaches
only the named optional reference; it preserves assets used by saved versions.
Removal clears layout rows because later reference indices may shift. Both
attachment and removal require saving a complete reviewed prompt before submission.

Generation snapshots retain optional references and their purposes for fresh
follow-up versions. Captions and layout rows may cite attached ref_image_2 through
ref_image_9; unattached tags are rejected. All reference images use the same safe
attachment downloader and image validation. Combined inputs are limited to
20 MiB to bound Worker memory; missing stored images and oversized input sets fail
before reserving a paid request. Native uploads and reference removal never submit
to BFL. Reference metadata includes `size` in bytes.

The Studio opens on the private library at `/` and `/library`; the groups are at
`/groups` and connection setup at `/connect`. All views share the document shell
(`#src/app/ui/studio-ssr-document.ts` and `#src/app/ui/studio-app/studio-app.ts`), its floating glass dock
(`#src/app/ui/studio-dock/studio-dock.ts`: Library, Groups and Connection) and the
dark glass design tokens in `@studio/ui/shared/ui/styles/tokens.module.css`; component styles
live in CSS modules, not in a global stylesheet. The layout is mobile-first: the grid
grows from three columns on a phone to eight on a wide screen, and the viewer's
details open as a bottom sheet on a phone and a side panel on a desktop. Connection status is read from Studio
and supports keyboard form submission without exposing or retaining the key input.

Output resolution is a saved draft setting, not prompt prose. User requests such as
"generate in 4K" are routed by the plugin to `compose_update({draftId,
resolution:"4k"})`, then the normal generation flow without an extra confirmation. Drafts
default to `2k`. Supported BFL classes are `768sq`, `1k`, `1.5k`, `2k`, `4k`
and `match_input` (see https://docs.bfl.ai/api-reference/utility/generate-an-image-with-flux-3).
Exact pixel dimensions vary with aspect ratio; width/height overrides are not exposed.
Resolution is snapshotted with each submission, reported in job/history/result
metadata and inherited from the selected version by a fresh prompt-revision draft.
Changing a draft setting does not mutate previous jobs or bypass request idempotency,
reference checks or the user-requested workflow. Resolution-like wording in a caption alone
does not override the structured setting. Grounding remains false and aspect ratio
automatic.

Provider result downloads accept up to 48 MiB for larger-resolution images. The
adapter checks declared size and counts streamed bytes, cancelling as soon as the
limit is exceeded before assembling the result. Upload limits remain unchanged.

Preview delivery is separate from original downloads. Library tiles and group
covers use centered 4:5 crops at 320 or 640 px. The viewer uses uncropped,
aspect-correct previews at 960, 1600 or 2048 px, selected for the
rendered size and screen density. The request that stores a finished result also
renders its standard previews (both tiles and the 1600 and 2048 px detail
previews, `STANDARD_PREVIEW_REQUESTS`), so the library and the viewer find them
cached; any other preview is rendered when it is first requested. Previews narrower
than 1600 px of an original wider than that are rendered from the cached 1600 px
detail preview, the working copy (`working-copy.ts`), instead of decoding the
original again. The first screen of library tiles and the viewer's shown slide and
its neighbours load eagerly; other images load as they come near the screen. Images are never upscaled; opaque previews use
JPEG, while alpha-bearing previews preserve transparency as PNG. An already-small
original is reused only when it fits the preview bounds and would be smaller than
re-encoding it. `/download/:draftId/:requestId` still streams the untouched
original file, preserving its MIME type, resolution and byte content.

The pinned purejsimage codec runs inside the existing Worker with bounded input,
pixel and memory limits. R2 range reads are buffered in 8 MiB blocks, so a typical
original is read in one request; expensive codec pipelines run serially per isolate. No external image service or public
source URL is used. Variants are cached privately in R2 and their dimensions in D1, under the owning
user and generation. Preview widths/view types are allowlisted, and every preview
URL names the preview version (`version`), which the route requires to be current. A
saved preview is served after the ownership/deletion check without reading the
original, as `private, max-age=31536000, immutable`; ETags still answer a
revalidation with a 304. Every `Cache-Control` header is built from the named
policies in `src/app/http/cache-policies.ts`.
Deleting a generation purges all preview variants and metadata; late writes are
removed if deletion races a transform. Preview failures do not fall back to sending
the full original, and never block the separate original download route.

## Generation groups

Ask Studio for a specific number of images, for example “Generate 6 variations.” Counts from 1 to 50 are supported per request. After the existing images and the questionnaire stages are complete, the plugin submits the requested count without an extra confirmation. Every image uses the group's saved prompt, references and resolution and can incur a BFL charge. Separate model runs may produce different results; no fixed degree of variation is guaranteed.

A group grows. **Repeat** on a result page submits that image's saved input again as one new paid image, shows its progress inline and links to it once it is ready; the repeat joins the original's group, or forms a new group with a standalone original, and its page links back to the image it repeats and to its group. On a group page, the round **Add images** button in the header, beside the delete and refresh buttons, asks how many images to add (1 by default) and submits them only after a dialog has stated the number of paid images.

The library shows one group card. Open it for its images in the order they joined, progress, the shared prompt and a download for each untouched original. Previews use the same optimized image pipeline as individual results. You may delete an image or the whole group. Deletion does not cancel or refund already-running BFL jobs.

The hosted MCP tools are `compose_generate_group`, `compose_group_status`, `compose_poll_group`, `compose_delete_group` and `compose_repeat`. A group request submits at most three images per call; repeat it with the same request ID while `submissionRemaining` is true. The same request ID never pays twice, and a larger count under it submits only the extra images. `compose_repeat` repeats one generation under a new repeat request ID; calling it again with that ID returns the same repeat. Polling rotates through at most three members per call. Reopening a group page checks existing jobs without starting paid work.

## Model-visible image inspection

`compose_inspect_image({draftId,requestId,width?})` returns one MCP `image` content block containing actual pixels of the signed-in user's ready stored generation. `InspectionService` checks access/readiness before rendering and again before returning, and uses `PreviewService`'s uncropped detail previews (960 default; 1600 or 2048 optional). The same typed block is available at `structuredContent.image` for hosts exposing structured results only. The plugin forwards that block through the host image helper; ordinary text contains only metadata. The transport includes both copies, each capped at 2 MiB before base64 expansion. Metadata without a forwarded image stops visual verification. Unsupported MIME, oversized, missing, deleted and unavailable images fail without submitting paid work. Storage streams are released after reads and refusals. Originals and private result-page links remain unchanged.

`InspectionSummarySchema` describes the small JSON/text metadata, with no image data. Only the MCP image block carries pixels. Polling and result descriptors stay small. The plugin calls inspection after result retrieval and per Ready group member, reports observed discrepancies, and uses the existing child-draft workflow for user-authorized targeted corrections. Inspection itself never grants paid retry authorization.

## Generation modes

After scene and person uploads, `nextStage` is `generationMode`. The catalog publishes exactly three fixed options and `defaultOptionId: "walk_through"`. `GenerationModeAnswerSchema` restricts persisted mode IDs to `surprise_me`, `walk_through` and `walk_through_and_verify`; mode selection precedes creative answers and is snapshotted with generations and inherited by correction children. Creative stages still validate in catalog order when the assistant resolves them in Surprise me. Every draft view and draft summary reports `awaiting`: `user` while it waits for an image, the mode or a walk-through choice; `assistant` at `reviewAndGenerate` and at every creative choice of a Surprise me draft, so the assistant keeps working in the same turn instead of asking; and `result` once a generation (`compose_generate`) or a generation group (`compose_generate_group`) was submitted from the draft and recorded as its `lastJob`, which is then tracked and never submitted again. A draft renders one individual generation at a time: `compose_generate` claims the draft for its request before the generation record is claimed and BFL is asked (`claimSubmission` in `features/drafts/model/submission-claim.ts`, swapped into the stored row by `SqlCompositions.claimSubmission`), a repeated call with that request ID returns the same generation, and a call with any other request ID fails with a `ValidationError` naming the submitted request. A claim supersedes the request a draft names when that request has no record, is a generation group, was deleted or ended in `Error`, `Failed`, `Content Moderated`, `Request Moderated`, `Task not found` or `Rejected` (`submissionClaim` in `features/generations/lib/draft-claim.ts`); a running, `Ready` or `Unknown` generation keeps its draft.

The plugin presents the mode choice and controls execution: Surprise me delegates creative decisions and generates once; Walk through keeps the questionnaire and generates once; Walk through and verify keeps the questionnaire and automatically inspects/corrects the result until it fits the confirmed brief or reaches five additional paid attempts. `compose_edit` of a Walk through and verify version requires `purpose`: `correction` records the requested output it corrects (the group for a group member) as the child's `correction.root`, so chained and sibling corrections share one budget, while `user_edit` starts a new requested output with its own budget. Submitting a correction draft reserves one of its root's `MAX_VERIFICATION_RETRIES` slots in `correction_attempts` (`SqlCorrectionBudgets`) in one statement before BFL is called; a resubmitted request ID keeps its slot, a correction whose draft refuses its claim gives its slot back (`SqlCorrectionBudgets.release`), and the sixth correction fails with `CorrectionBudgetSpentError`. A correction draft cannot start a group. The backend does not run a background quality loop; the server enforces only the budget, not whether a correction was needed. The paid limit is visible before selection. All modes inspect their result; only verification mode authorizes automatic paid corrections.
