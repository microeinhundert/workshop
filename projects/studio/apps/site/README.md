# FLUX Person Compose

Private BFL backend for the conversational ChatGPT plugin. The creative workflow
runs in chat; the private website manages the connection, generation library, group details and original downloads.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the general architecture rules: layer boundaries, ports, runtime and boundary invariants.

## Development

Install from the repository root (`npm install`), which holds the one `package-lock.json` and `node_modules/`. Run the tasks from this directory, where `turbo` scopes itself to the Site:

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

The class-name typings of the CSS modules (`*.module.css.d.ts`) are git-ignored and generated, by `npm install` (the `prepare` script), by the Turborepo tasks above, and by the dev server and the build. A fresh git worktree has none until one of these ran, so a lint or type check run straight from the package (`npx effect-tsgo --tsrs-lint vp lint <files>`, `npm run typecheck`) reports TS2307 for every `*.module.css` import and the `no-unsafe-*` errors that follow. Generate them first, for the Site and the `@microeinhundert/studio-ui` package it imports from:

```sh
npx turbo run css:types           # the typings of this package and of its workspace dependencies
```

The package scripts (`npm run lint`, `npm test`, …) run only their own command: `npm test` does not build first, so `tests/app/worker.artifact.test.ts` and `tests/app/worker.artifact-size.test.ts` read whatever `dist/` holds.

### Signing in locally

In production the ChatGPT Sites platform signs people in. Under `npm run dev`, `@microeinhundert/studio-sites-vite-plugin` emulates it with one local account, Seedy (`seedy@sites.test`); the dev server prints `Sites local sign-in: seedy@sites.test` when it starts. To sign in:

1. In `projects/studio/apps/site/`, copy `.env.example` to `.env` and set `CREDENTIAL_ENCRYPTION_KEY` to a hex AES key (for example `openssl rand -hex 32`) and `MIGRATION_TOKEN` to any string.
2. Run `npm run dev`, then, in a second terminal, `npm run db -- migrate`: until the schema is applied every page answers 503. The command addresses `http://localhost:5173`; when the dev server took another port, set `STUDIO_LOCAL_URL` to the URL it prints.
3. Open `/signin-with-chatgpt?return_to=/` on the `Local:` URL the dev server prints, by default `http://localhost:5173/signin-with-chatgpt?return_to=/`. It sets the `__sites_local_auth` cookie and redirects to `return_to`, and from then on the Site sees Seedy's identity.
4. Open `/signout-with-chatgpt` to sign out again.

Only requests from this machine to a loopback host (`localhost`, `127.0.0.1`, `::1`) can sign in; any other request to a sign-in path gets `403`. `/callback`, where the platform completes a real sign-in, answers `501` locally. To work with images, connect a BFL API key through `/connect` once signed in. The [`@microeinhundert/studio-sites-vite-plugin` README](../../packages/sites-vite-plugin/README.md#local-sign-in) describes the emulation in full.

### Running with seed data

`npm run browser-tests -- serve`, run in `projects/studio/apps/browser-tests/`, starts the dev server with seeded state and needs no `.env`: it sets its own encryption key and migration token, migrates the database and answers every outbound request with a fake BFL, so generations finish without spending credits. `--scenario` takes a JSON list of builders, run in order after the local storage (`.wrangler/state`) is emptied:

```sh
npm run browser-tests -- serve --scenario '[{"builder":"completed-generations","count":3}]'
npm run browser-tests -- serve --scenario '[{"builder":"completed-generations","count":2},{"builder":"failed-generation"}]'
npm run browser-tests -- serve --scenario '[{"builder":"group-in-progress","size":4}]' --bfl-behaviour failed
```

The builders are `connected-key`, `empty-library`, `completed-generations` (`count` 1 to 6), `group-in-progress` (`size` 2 to 6) and `failed-generation`; the [browser-tests README](../browser-tests/README.md#seeding) describes each. The command prints the sign-in URL (by default `http://localhost:5173/signin-with-chatgpt?return_to=/connect`); any key of at least 8 characters connects. `--bfl-behaviour` decides how new generations end (`success` by default) and `--port` moves the dev server. Without `--scenario` the state of the last run stays. Keep using `serve` for seeded state: `npm run dev` reads the key of your `.env`, which cannot decrypt the key the seeding connected.

## Tests

Most suites import the Worker from source; a Vite plugin supplies the compiled browser assets through the `studio:assets` module, and the artifact suite checks the built `dist/` output. No test contacts BFL or production storage.

`npm run dev` needs no prior build. It runs the Worker in workerd through `@cloudflare/vite-plugin`, with a local R2 bucket and D1 database persisted in the untracked `.wrangler/state` directory (or the folder `STUDIO_STATE_FOLDER` names, which browser testing sets for every run); it cannot access production images, records or saved credentials. Its pages answer 503 until `npm run db -- migrate` has applied the schema. Open `/signin-with-chatgpt?return_to=/` to sign in as the emulated local user ([Signing in locally](#signing-in-locally)); `npm run browser-tests -- serve` in `projects/studio/apps/browser-tests/` starts it with seeded state instead ([Running with seed data](#running-with-seed-data)). Local secrets such as `CREDENTIAL_ENCRYPTION_KEY` and `MIGRATION_TOKEN` go in an untracked `.env` copied from `.env.example`; `npm run db` reads the same file. Production publication goes through ChatGPT Sites with a checkout of this subtree prepared by the repository's `@microeinhundert/studio-sites-checkout` (`node projects/studio/packages/sites-checkout/src/app/cli.ts <checkout>`); see [Installing into ChatGPT](../../../../README.md#installing-into-chatgpt).

`npm run dev` also runs the [Effect UI DevTools](https://github.com/Effect-TS/ui) (`studioDevTools` of `@microeinhundert/studio-vite-plugins`, wired in `vite.config.ts`). A pill at the bottom right of every hydrated page opens the overlay, which records the app's messages, state and instances. The DevTools server at `http://127.0.0.1:4774` serves the same data to agents over MCP (`/mcp`, the `effect-ui-devtools` server of the repository's `.mcp.json` and `.codex/config.toml`), including dispatching messages. When it cannot bind its port, because another checkout's dev server holds it, `npm run dev` fails instead of starting with pages that would report to the other server. In that run the page policy (`src/app/http/page-csp-policy.ts`) adds the server to `connect-src`, `data:` to `img-src`, and replaces the style nonce with `'self' 'unsafe-inline'`, because the overlay writes inline styles into its frame. `STUDIO_DEVTOOLS=false npm run dev` turns them off, as browser testing does (`0`, `no`, `n` and `off` also do). `vp build` folds every DevTools branch away (`import.meta.env.STUDIO_DEVTOOLS` is `'false'`), so the deployed Worker and browser bundle carry neither the package nor the relaxed policy.

`STUDIO_CLOCK_START=<ISO 8601 instant> npm run dev` starts the Worker's clock at that instant when the dev server starts, from where it advances in real time (`studioClock` of `@microeinhundert/studio-vite-plugins`, which also defines the real instant the server started as `STUDIO_SERVER_STARTED_AT`, read by `devClockLayer` of `src/app/dev-clock.ts`), so a reload of the Worker after an edit keeps the clock where it was; browser testing's runs set it so the dates they seed read the same on every day. `vp build` ignores it, so the deployed Worker always runs on the real clock.

## Runtime configuration

Set `CREDENTIAL_ENCRYPTION_KEY` and `MIGRATION_TOKEN` through the hosted secret settings. BFL API keys are entered privately through `/connect`, verified with BFL, and stored encrypted per user in D1. Records live in the D1 database `DB`; R2 (`BUCKET`) holds only uploaded images, results and previews. `MIGRATION_TOKEN` admits the `studio-db` CLI to `/admin/migrate` and `/admin/migrations`; without it those endpoints answer 404. Do not place credentials in source, hosting manifests, logs or prompts.

### Worker size

The Worker deploys as the single module `dist/server/index.js` (about 9.2 MB, about 2.3 MB gzipped), which embeds the pages' browser bundle and the MCP Apps widget's script. Cloudflare limits a Worker's uncompressed bundle to 64 MiB on every plan and no longer limits its compressed size (the [Workers limits](https://developers.cloudflare.com/workers/platform/limits/#worker-size), since 2026-09-04); a Worker must also run its global scope within 1 second at startup, which a larger bundle slows. The Site is held to the 64 MiB (`WORKER_SIZE_LIMIT_BYTES` of `tests/app/worker.artifact-size.test.ts`, which `npm run test:artifact` runs against the built module and `npx turbo run test` runs after the build).

### Snapshot Finder providers

The Snapshot Finder (`/snapshots` and the `snapshot_*` MCP tools) reads its provider settings in the Worker, through `Config`, when a search or a detail asks for them. None of them is needed to start the Worker or to run the tests: `npm test` of `projects/studio/packages/image-search` and the Site's snapshot suites pass with none set, and a Worker started without them answers `SearchSnapshots` with Commons and Flickr listed as failed with a `ProviderNotConfigured` reason that names the missing setting, and Openverse answering. An empty value, as `.env.example` leaves them, counts as unset. Set them locally in `.env` and in hosting as secrets ([projects/studio/docs/sites-deployment.md](../../docs/sites-deployment.md#configure-hosting)).

| Setting                                          | Needed for                    | Without it                                                                                                                                                                                                                       |
| ------------------------------------------------ | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WIKIMEDIA_USER_AGENT`                           | Commons, the main source      | Commons is listed as not configured. Openverse states no capture dates, so its photographs fail the strict capture-date rule and the gallery stays empty. Downloads from Wikimedia hosts are sent without the identifying agent. |
| `OPENVERSE_CLIENT_ID`, `OPENVERSE_CLIENT_SECRET` | Openverse's higher rate limit | Openverse is searched anonymously. Both must be set for the client credentials to be used.                                                                                                                                       |
| `FLICKR_API_KEY`, `FLICKR_KEY_USE_CONFIRMED`     | Flickr, off unless configured | Flickr is listed as not configured and no Flickr request is made. It is on only with the key set and `FLICKR_KEY_USE_CONFIRMED=true`, which confirms that the key's terms permit this use.                                       |

The [`@microeinhundert/studio-image-search` README](../../packages/image-search/README.md#settings) says how each adapter reads its setting. Its live smoke suites reach the real providers, outside `npm run check`; from `projects/studio/packages/image-search`:

```sh
SNAPSHOTS_LIVE=1 WIKIMEDIA_USER_AGENT='<client>/<version> (<contact>)' npm run test:live -- tests/features/commons tests/features/openverse
SNAPSHOTS_LIVE=1 FLICKR_API_KEY='<key>' FLICKR_KEY_USE_CONFIRMED=true npm run test:live -- tests/features/flickr
```

Provider GETs are cached through the Workers Cache API (`WorkersResponseCache` in `src/shared/api/workers-response-cache.ts`), for `SEARCH_CACHE_LIFETIME` (10 minutes) on searches and `DETAIL_CACHE_LIFETIME` (24 hours) on detail lookups (`src/shared/model/provider-cache-lifetime.ts`); nothing is copied to D1. The Cache API stores only on a Worker served from a custom domain or route: on `*.workers.dev` and in dashboard and Playground previews its operations have no effect, so every lookup misses and each search reaches its providers, and behind Cloudflare Access it is not available. Whether the hosted Sites domain keeps the cache has not been verified.

## Reading drafts and results

- `compose_draft_state` returns a draft's saved state without image bytes, for routine checks after the references have been inspected.
- `compose_read` is the pixel-bearing read for initial, changed or missing visual context. The saved references arrive as native MCP image content of the result, one image per reference in the order of the keys of `images` (scene, person, then the optional references), each a bounded preview (`MAX_PREVIEW_SIDE`, `features/drafts/model/reference-preview.ts`), never the stored original, so a read stays small enough for the chat. The structured content (`DraftReadSummarySchema`) and the text summary hold the metadata only, without image bytes.
- Both reads enforce draft ownership.
- `compose_edit` requires its `purpose` for a verification-mode version, so a client with an outdated `compose_edit` schema must refresh its connection before editing one.

Completed results include a private `result.viewUrl` to `/results/:draftId/:requestId`. That page, `/image/:draftId/:requestId` (the preview) and `/download/:draftId/:requestId` (the untouched original) enforce the signed-in user's draft ownership, as do the reference routes under them. Opening a result page uses stored metadata and never submits or polls a BFL generation. A generation pins each of its references by image id, and an upload is written once under a fresh id and never replaced, so the references outlive later edits to the draft.

## Attachments

Photos reach the Studio only through the draft card's upload control, which uploads the file to ChatGPT and calls `compose_attach_image` (a tool only the widget may call) with its download link; the model asks for a named reference photo with `compose_request_reference`, which shows the card with an upload control for it. Download links of uploaded photos accept HTTPS subdomains of the OpenAI file hosts and of `blob.core.windows.net`; each suffix includes a leading dot to reject deceptive lookalikes, and credentials, custom ports, fragments and redirects are blocked. `compose_attach_image_url` attaches a linked web image: only plain public HTTPS URLs are fetched, and every redirect target is checked by the same policy before it is requested. Both share the 9 MiB download limit, the image validation and the upright JPEG storage. Attachments open with every stable purejsimage codec and its experimental HEIC/HEIF codec (`#src/shared/api/opened-image.ts`); HEIC commonly carries HEVC/H.265 content that may be subject to third-party patent rights.

## Chat cards

The nine draft tools (`compose_create`, `compose_draft_state`, `compose_read`, `compose_attach_image`, `compose_attach_image_url`, `compose_attach_snapshot`, `compose_update`, `compose_remove_reference`, `compose_request_reference`), the four result tools (`compose_result`, `compose_poll`, `compose_group_status`, `compose_poll_group`) and `snapshot_preview` link an MCP Apps widget, the resource `ui://studio/widget-v3.html` of type `text/html;profile=mcp-app`. Hosts that show widgets draw a draft card (thumbnails, prompt and options, attachment status, the upload control of the photo it asks for, and for a snapshot scene the credit and share-alike note), a result card (the images, size, model, date, and **Download** and **Details** buttons) or a snapshot card (the thumbnails of the snapshots shown, each with its title and snapshot ID); other hosts read the tool's text and structured result as before.

The pictures travel in the tool result's `_meta`, which only the widget receives: `_meta.draftCard` carries the `card-640` thumbnails, and `_meta['studio/resultCard']` carries one preview per image, at most 96 KiB each and 384 KiB per result (an image past the budget shows no picture and keeps its buttons). The resource declares a content security policy with no connections and no outside resources, and `_meta.ui.domain` names the Site's origin. **Download** and **Details** ask the host to open the original's download URL and the result page (`ui/open-link`) in the user's browser.

The widget's one tool call is the draft card's upload; every other change goes through the chat. There are no snapshot widgets yet and no zip download. See [ARCHITECTURE.md](ARCHITECTURE.md#mcp-apps-widget).

## Library and favorites

`/library` (also `/`) lists every image, group members included; `/groups` shows a folder per generation group. While the viewer is open the address names the shown image (`?image=<key>`), so the image can be shared or reloaded; Back leaves the page as before. Without JavaScript a tile links to its result page. Favorites are site-only: no MCP tool reads or changes them, and deleting a generation clears its favorite.

## Deletion

`compose_delete_generation` deletes a generation's saved result and removes it from the library and history. It preserves drafts, reference photos and existing follow-up drafts, does not cancel a provider job or refund a charge, and is idempotent and scoped to the authenticated owner. Deletion purges prompt and provider metadata and keeps only a Deleted marker with the draft and request IDs and the deletion time, so a reused request ID cannot create another paid submission. Conditional job writes stop concurrent polls from overwriting the marker; a late result download is purged, and so are previews a transform writes after the deletion. A failed image purge can be retried with the same arguments.

## Polling

`compose_poll` with `waitSeconds` checks the same saved BFL job at `POLL_CHECK_INTERVAL` until completion, a terminal state or the end of the wait (`MAX_POLL_WAIT`, `features/generations/model/polling-policy.ts`). ChatGPT continues the same request automatically in its active turn while `polling.continuePolling` is true and delivers the result link when Ready. It never resubmits a paid generation to poll or recover status. Waits are awaited and bounded inside the hosted request, not detached background work, so no completion message is promised after the host stops the assistant turn or the user closes the conversation.

## Prompts and revisions

New jobs save the exact assembled BFL prompt before submission; it stays with that generation when the draft is edited and is not repeated in normal tool responses. Prompt text is HTML-escaped and stays behind the owner-only result access checks.

Follow-up versions use prompt revision rather than the generated output as an image input. `compose_edit` copies the selected generation's saved caption, layout and confirmed answers into a child draft, reusing the original scene and person; `revisionPending` blocks submission until `compose_update` saves the complete revised prompt. Preparing a revision never reads or copies result pixels or submits a paid generation.

## Questionnaire and references

The questionnaire follows the stage catalog (`STAGE_CATALOG`, `src/features/drafts/model/stage-catalog.ts`), which `compose_stage_catalog` publishes. Every draft view reports `nextStage`, derived from the catalog, the attached images and the answers; answers to a stage that an earlier change made inapplicable are dropped.

Optional user-requested images attach with `role:"reference"`, a stable `referenceKey` and a required `purpose`. Scene and person keep image positions 1 and 2; up to eight optional images follow, matching BFL's ten-reference limit (https://docs.bfl.ai/flux_3_1/flux31_image_overview). Reusing a key replaces that image in place, and removing a reference clears the layout rows, since later reference indices may shift; both require saving a complete reviewed prompt before submission. Combined inputs are limited to 20 MiB to bound Worker memory, and missing stored images and oversized input sets fail before a paid request is reserved. Attaching and removing references never submits to BFL.

## Output resolution

Output resolution is a saved draft setting, not prompt prose: the plugin routes a request such as "generate in 4K" to `compose_update({draftId, resolution:"4k"})`, and resolution-like wording in a caption alone does not override it. The supported values are FLUX 3.1 Image's (`ResolutionSchema` in `src/features/drafts/model/resolution.ts`, https://docs.bfl.ai/api-reference/utility/generate-an-image-with-flux-3-1): `1MP` to `16MP`, the pixel areas `1k`, `2k` (the default) and `4k`, the 16:9 sizes `hd`, `fhd`, `qhd` and `uhd`, `match_first_image` (the scene's pixel count) and `auto`; exact pixel dimensions of the area classes vary with the aspect ratio, and width and height overrides are not exposed. Migration 12 (`0012-flux-3-1-resolutions.ts`) gives stored records the nearest of these values. Resolution is snapshotted with each submission and inherited by a prompt-revision draft; changing it does not change previous jobs or bypass request idempotency. Result downloads accept up to 48 MiB for the larger resolutions, cancelled as soon as the streamed bytes exceed it.

## Previews

Preview delivery is separate from original downloads: `/download/:draftId/:requestId` streams the untouched original. Previews run on the pinned purejsimage codec inside the Worker, with bounded input, pixel and memory limits and expensive codec pipelines run serially per isolate; no external image service or public source URL is used. Variants are cached privately in R2 under the owning user and generation, and a saved preview is served after the ownership and deletion check without reading the original. Preview failures never fall back to sending the full original and never block the original download.

## Generation groups

Ask Studio for a specific number of images, for example "Generate 6 variations"; counts from 1 to 50 are supported per request. After the images and the questionnaire stages are complete, the plugin submits the requested count without an extra confirmation. Every image uses the group's saved prompt, references and resolution and can incur a BFL charge; separate model runs may produce different results, and no fixed degree of variation is guaranteed.

A group grows. **Repeat** on a result submits that image's saved input again as one new paid image; the repeat joins the original's group, or forms a new group with a standalone original. On a group page, **Add images** submits more images only after a dialog has stated the number of paid images. Deleting an image or a group does not cancel or refund already-running BFL jobs.

A group request submits at most `GROUP_WORK_PER_CALL` images per call; repeat it with the same request ID while `submissionRemaining` is true. The same request ID never pays twice, and a larger count under it submits only the extra images. `compose_repeat` called again with the same repeat request ID returns the same repeat. Reopening a group page checks existing jobs without starting paid work.

## Model-visible image inspection

`compose_inspect_image` returns the actual pixels of the signed-in user's ready stored generation, from its uncropped detail previews, as one native MCP image content block, capped at `MAX_INSPECTION_BYTES` before base64 expansion; its structured content and text summary (`InspectionSummarySchema`) hold the metadata only, without image bytes. A result without its image block stops visual verification. Inspection never submits paid work and never grants paid retry authorization; the plugin inspects after result retrieval and per Ready group member and uses the child-draft workflow for corrections.

## Finding and attaching a snapshot from the chat

Five MCP tools answer through the same linked views as the Snapshot Finder's RPCs (`SNAPSHOT_TOOL_VIEWS`), never generate or charge, and never present a snapshot as a verified camera original. Each runs under the user's saved search defaults (`SnapshotChoices` preferences), the licence mode among them; no tool input names a licence mode, the closed input schemas refuse one, and the search's eligibility rules never include no-derivatives or unknown licences. `snapshot_search` takes free text, a place and scene preset, orientation, indoors or outdoors, a minimum size and a cursor, and lists a page of at most `MAX_FOUND_SNAPSHOTS` eligible snapshots (the search start's `pageSize`, whose cursor continues right after the last one listed) with their place and capture date and the evidence for both, size, licence class and authenticity status, plus the page's warnings. Each summary carries its `originKey`: summaries that share one are the same photograph, which two providers can list on different pages under their own IDs. A provider that could not answer is listed with its wait and the others' snapshots still come; it keeps its position and a later page asks it again, so a photograph can come back under another provider's ID with the same `originKey`. The paging protocol is model-checked in `projects/studio/packages/image-search/specs/snapshot-paging/`. `snapshot_saved` lists the favorites and the collections as the same summaries, only those the saved licence mode allows, and reads only what it shows (`SnapshotChoices.newestFavorites`, `SnapshotCollections.members` with a limit), each list limited to its newest (`MAX_SAVED_FAVORITES`, `MAX_SAVED_COLLECTIONS`, `MAX_SAVED_COLLECTION_SNAPSHOTS`) with its count and a note naming what the limit left out. `snapshot_inspect` takes one to `MAX_PREVIEWED_SNAPSHOTS` snapshot IDs and delivers each provider preview as native MCP image content of at most 1280 pixels, one image per snapshot in the order asked for (`SnapshotPreviewService`: the preview file is fetched through `SnapshotFiles` from the variant hosts, read under the attachment cap, scaled under the `CodecPermit` and capped at `MAX_INSPECTION_BYTES`), while the structured content (`SnapshotPreviewSummariesSchema`) holds each preview's metadata without image bytes; each preview gets an equal share of `MAX_INSPECTION_BYTES`, and a failure to scale one names its snapshot. `snapshot_preview` takes one to `MAX_CARD_SNAPSHOTS` snapshot IDs and shows them to the person as the widget's snapshot card (`SnapshotPreviewService.card`, through the same rights check, file source and line of previews as `snapshot_inspect`): each thumbnail is scaled to the widths of `cardPreviewPlan` and carried in `_meta['studio/snapshotCard']` within an equal share of `MAX_CARD_PREVIEW_TOTAL_BYTES`, while the structured content and the summary say only which snapshots show a picture; a snapshot whose rights, detail or preview fail keeps its tile with a note, and the others still show. `snapshot_search`, `snapshot_saved` and `snapshot_inspect` direct the model to it before the person chooses. `compose_attach_snapshot` attaches a snapshot ID, found or pasted, as a draft's scene through `attachSnapshotScene`, which stores its provenance.

## Generation modes

After the scene and person uploads, `nextStage` is `generationMode`, with three fixed options: Surprise me delegates creative decisions and generates once; Walk through keeps the questionnaire and generates once; Walk through and verify keeps the questionnaire and automatically inspects and corrects the result until it fits the confirmed brief or reaches five additional paid attempts (`MAX_VERIFICATION_RETRIES`). The paid limit is visible before selection. Every draft view reports `awaiting` (`user`, `assistant` or `result`), so the assistant keeps working in the same turn where no choice is the user's.

A draft renders one individual generation at a time: `compose_generate` claims the draft for its request before BFL is asked, a repeated call with that request ID returns the same generation, and a call with another request ID fails with a `ValidationError` naming the submitted request. A new claim supersedes the request a draft names when that request is a generation group, was deleted or failed, or when it still has no record a minute after its claim (`features/generations/lib/draft-claim.ts`); a running, `Ready` or `Unknown` generation keeps its draft.

`compose_edit` of a Walk through and verify version requires `purpose`: `correction` shares the budget of the requested output it corrects (the group for a group member), so chained and sibling corrections share one budget, while `user_edit` starts a new requested output with its own. Submitting a correction reserves one budget slot before BFL is called; a resubmitted request ID keeps its slot, a correction whose draft refuses its claim gives its slot back, and the sixth correction fails with `CorrectionBudgetSpentError`. A correction draft cannot start a group. The backend runs no background quality loop: the server enforces only the budget, not whether a correction was needed.
