# @microeinhundert/studio-site

The Studio Site: a private ChatGPT Site, deployed as a Cloudflare Worker, that composes a person into a scene with FLUX (BFL) and keeps the user's generations in a private library. The creative workflow runs in the ChatGPT conversation through the Site's MCP tools and a chat widget; the website manages the BFL connection, the generation library, group details and original downloads. The package is private.

## Usage

Install from the repository root (`npm install`), which holds the one `package-lock.json`, and run the commands from this folder.

```sh
npm run dev                       # the Worker in workerd with local R2 and D1 and emulated sign-in
npm run db -- migrate             # apply pending schema migrations (--target local|hosted, default local)
npm run db -- status              # list applied and pending schema migrations
npm run build                     # dist/server/index.js and dist/.openai/hosting.json
```

### Signing in locally

In production the ChatGPT Sites platform signs people in. Under `npm run dev`, `@microeinhundert/studio-sites-vite-plugin` emulates it with one local account, Seedy (`seedy@sites.test`). To sign in:

1. Copy `.env.example` to `.env` and set `CREDENTIAL_ENCRYPTION_KEY` to a hex AES key (for example `openssl rand -hex 32`) and `MIGRATION_TOKEN` to any string.
2. Run `npm run dev`, then, in a second terminal, `npm run db -- migrate`: until the schema is applied every page answers 503. The command addresses `http://localhost:5173`; when the dev server took another port, set `STUDIO_LOCAL_URL` to the URL it prints.
3. Open `/signin-with-chatgpt?return_to=/` on the `Local:` URL the dev server prints. It sets a cookie and redirects to `return_to`; from then on the Site sees Seedy's identity. `/signout-with-chatgpt` signs out again.
4. Connect a BFL API key through `/connect` to work with images.

Only requests from this machine to a loopback host can sign in; any other request to a sign-in path gets `403`, and `/callback` answers `501`. The [`@microeinhundert/studio-sites-vite-plugin` README](../../packages/sites-vite-plugin/README.md#local-sign-in) describes the emulation.

### Running with seed data

`npm run browser-tests -- serve`, run in `projects/studio/apps/browser-tests/`, starts the dev server with seeded state and needs no `.env`: it sets its own keys, migrates the database and answers every outbound request with a fake BFL, so generations finish without spending credits. It prints the sign-in URL; any key of at least 8 characters connects. `--scenario` takes the builders described in the [browser-tests README](../browser-tests/README.md#seeding):

```sh
npm run browser-tests -- serve --scenario '[{"builder":"completed-generations","count":2},{"builder":"failed-generation"}]'
npm run browser-tests -- serve --scenario '[{"builder":"group-in-progress","size":4}]' --bfl-behaviour failed
```

### Publishing

The Site is published through ChatGPT Sites from a checkout of this subtree prepared by `@microeinhundert/studio-sites-checkout`. The steps and the hosted settings are in [Installing into ChatGPT](../../README.md#installing-into-chatgpt) of the Studio's README and in the [deployment runbook](../../docs/sites-deployment.md).

## Reference

### Settings

`CREDENTIAL_ENCRYPTION_KEY` and `MIGRATION_TOKEN` are set through the hosted secret settings, locally in `.env`. Do not place credentials in source, hosting manifests, logs or prompts.

| Setting                                          | Needed for                                                                                                                                                                                                                                               |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CREDENTIAL_ENCRYPTION_KEY`                      | The key that encrypts saved BFL API keys at rest.                                                                                                                                                                                                        |
| `MIGRATION_TOKEN`                                | Admits the `studio-db` CLI (`npm run db`) to `/admin/migrate` and `/admin/migrations`; without it those endpoints answer 404.                                                                                                                            |
| `STUDIO_ORIGIN`                                  | The origin of the chat widget's frame, the Site's own URL; empty uses the first deployment's URL.                                                                                                                                                        |
| `WIKIMEDIA_USER_AGENT`                           | Commons, the main snapshot source. Without it Commons is listed as not configured and the gallery stays empty, since Openverse states no capture dates.                                                                                                  |
| `OPENVERSE_CLIENT_ID`, `OPENVERSE_CLIENT_SECRET` | Openverse's higher rate limit; both must be set, otherwise Openverse is searched anonymously.                                                                                                                                                            |
| `FLICKR_API_KEY`, `FLICKR_KEY_USE_CONFIRMED`     | Flickr, off unless both are set; `FLICKR_KEY_USE_CONFIRMED=true` confirms that the key's terms permit this use.                                                                                                                                          |
| `SENTRY_DSN`                                     | Sends each request's spans, logs and defects, and the failures the widget reports (`compose_report_widget_failure`), to the Sentry project the DSN names; without it nothing is sent, and a malformed DSN is logged as `studio_telemetry_misconfigured`. |

BFL API keys are not settings: each user enters theirs privately through `/connect`, where it is verified with BFL and stored encrypted for that user. Records live in the D1 database `DB`; R2 (`BUCKET`) holds only uploaded images, results and previews.

The snapshot settings are optional: the Worker starts and the tests pass with none set, and an empty value counts as unset. [`@microeinhundert/studio-image-search`](../../packages/image-search/README.md#settings) says how each adapter reads its setting. Provider answers are cached through the Workers Cache API (10 minutes for searches, 24 hours for detail lookups), which stores only on a Worker served from a custom domain or route.

### Development server

`npm run dev` runs the Worker in workerd with a local R2 bucket and D1 database kept in `.cloudflare/state` (or the folder `STUDIO_STATE_FOLDER` names); it cannot reach production images, records or saved credentials. It needs no prior build.

- It runs the [Effect UI DevTools](https://github.com/Effect-TS/ui): a pill at the bottom right of every page opens the overlay with the app's messages, state and instances, and the server at `http://127.0.0.1:4774` serves them to agents over MCP (`/mcp`). `STUDIO_DEVTOOLS=false` turns them off; the build never contains them.
- `STUDIO_CLOCK_START=<ISO 8601 instant>` starts the Worker's clock at that instant, from where it advances in real time. The build ignores it.
- Where the environment sets `HTTPS_PROXY` (or `https_proxy`), as a cloud session does, and `SENTRY_DSN` is set, the Worker sends its telemetry to a relay on `127.0.0.1` that forwards it to Sentry through the proxy (`studioSentryRelay`), since workerd's `fetch` does not use the proxy; the dev server logs the relay's port at start.

### Chat tools and cards

The Site's MCP tools drive the composition from the chat; each tool's description (`src/app/mcp/tool-definitions.ts`) says what it takes and returns. The behaviour a person or an integrator relies on:

- **Draft and reads.** `compose_draft_state` returns a draft's saved state without image bytes; `compose_read` also returns the saved references as native MCP image content, each a bounded preview, never the stored original. Both enforce draft ownership.
- **Attachments.** Photos reach the Site through the draft card, which uploads the file to ChatGPT and calls `compose_attach_image` (only the widget may call it). `compose_attach_image_url` fetches a plain public HTTPS URL, checking every redirect target against the same policy. Both accept images up to 9 MiB and 64 megapixels and store them as upright JPEG, shrunk to at most 16 megapixels. HEIC and HEIF open through an experimental codec; HEIC commonly carries HEVC/H.265 content that may be subject to third-party patent rights.
- **Chat cards.** Draft, result and snapshot tools link an MCP Apps widget (`ui://studio/widget-v6.html`). Hosts that show widgets draw a draft card (thumbnails, the upload control of the photo it asks for, the two generation modes as buttons), a result card (the images, **Download** and **Details**) or a snapshot card; other hosts read the tool's text and structured result. The pictures travel in the tool result's `_meta`, which only the widget receives, and each result image is limited to 96 KiB (384 KiB per result): an image past the budget shows no picture and keeps its buttons. The widget saves uploads and mode choices, polls a generation and reports failures. `compose_show_draft` reopens the draft card when needed.
- **Generation modes.** After the scene and person photos, the draft asks for **Surprise me** (the assistant makes the creative decisions) or **Walk through** (one question at a time in chat). Draft reads and answer saves leave the question visible. Either generates one image; no mode inspects a finished image or submits another on its own.
- **Questionnaire and references.** `compose_stage_catalog` publishes the stages, and every draft view reports the `nextStage`. Optional reference images attach with a `referenceKey` and a `purpose`: the scene and person come first, up to eight more follow, and combined inputs are limited to 20 MiB. Attaching and removing references never submits to BFL.
- **Resolution.** Resolution is a saved draft setting (`compose_update({draftId, resolution:"4k"})`), not prompt prose. The values are those of FLUX 3.1 Image: `1MP` to `16MP`, `1k`, `2k` (the default), `4k`, `hd`, `fhd`, `qhd`, `uhd`, `match_first_image` and `auto`. Each submission snapshots it.
- **Generation and polling.** `compose_generate` submits one paid image; a repeated call with the same request ID returns the same generation and never pays twice. `compose_poll` with `waitSeconds` waits up to 20 seconds inside the request and never resubmits; no completion message is promised after the host stops the assistant turn.
- **Groups.** A request for 1 to 50 images submits them after the questionnaire without a further confirmation; every image can incur a BFL charge and separate runs may differ. A call submits at most three images; call again with the same request ID while `submissionRemaining` is true. **Repeat** on a result submits that image's saved input again as one new paid image into its group, and **Add images** on a group page states the number of paid images first. Reopening a page checks existing jobs without starting paid work.
- **Revisions.** `compose_edit` copies a generation's saved prompt inputs into a child draft; the revision is submitted only after `compose_update` saves the complete revised prompt. Result pixels are never read or copied.
- **Snapshots.** `snapshot_search`, `snapshot_saved`, `snapshot_inspect` and `snapshot_preview` list, inspect and show licensed photographs from the Snapshot Finder (`/snapshots`) under the user's saved search defaults, which include the licence mode; they never generate or charge, and never present a snapshot as a verified camera original. `compose_attach_snapshot` attaches a snapshot as a draft's scene and stores its provenance.

### Pages and results

- `/library` (also `/`) lists every image; `/groups` shows a folder per generation group. While the viewer is open the address names the shown image (`?image=<key>`). Favorites are site-only: no tool reads or changes them.
- A completed result has a private page `/results/:draftId/:requestId`, a preview at `/image/:draftId/:requestId` and the untouched original at `/download/:draftId/:requestId`. All of them, and the reference routes under them, check the signed-in user's ownership, and opening one never submits or polls a generation. Previews are rendered inside the Worker, are cached privately, and never replace the original: a preview failure does not block the download.
- A generation pins its references by image id, so they outlive later edits of the draft. The prompt that was submitted stays with the generation, HTML-escaped, behind the same ownership checks.
- `compose_delete_generation` deletes a generation's result, prompt and provider metadata and keeps only a marker with the draft and request ID, so a reused request ID cannot pay again; it does not cancel a running BFL job or refund a charge. `compose_delete_draft` deletes a draft that has no generation left, with its uploads when nothing else names them. Both are idempotent and scoped to the owner.
- The connection page's **Delete my data** removes everything of the user.

### Entries

- `.`: the hydration mark (`src/app/site.ts`), which the browser checks read to know a page has hydrated without loading the Site.
- `./vite.config.ts`: the Site's Vite configuration, which the browser-tests suites extend; a tool loads a Vite configuration by its own path.
- `./browser-bundle`: `tooling/vite/browser-bundle.ts`, the browser entries that the browser-tests CLI reads, and the Vite configuration loads by that path (no Worker code is in it).
- `./testing`: the helpers of `tests/helpers/testing.ts` that seed and drive a Site in the browser-tests (RPC clients, tool scenarios, worker requests).
- `./import-meta-env`, `./studio-assets`: type declarations that a `tsconfig` `types` entry loads, with no code.

## Limits

### Worker size

The Worker deploys as the single module `dist/server/index.js` (about 10 MB, about 2.4 MB gzipped), which embeds the pages' browser bundle and the widget's script. Cloudflare limits a Worker's uncompressed bundle to 64 MiB on every plan (the [Workers limits](https://developers.cloudflare.com/workers/platform/limits/#worker-size)) and no longer limits its compressed size (since 2026-09-04); a Worker must also run its global scope within 1 second at startup, which a larger bundle slows. The Site is held to the 64 MiB: `npm run test:artifact` checks the built module.

### Left out

- No zip download of results.
- A generation has no automatic quality loop: the model is given no pixels of a generated image, and another image is paid work only the user requests.

## Development

The gates are `npm run check` (format check, lint, type check, build and the full test suite through Turborepo) and the single tasks `npx turbo run lint`, `typecheck`, `test` and `test:artifact`; `npm run fmt` formats. `npm test` alone does not build first. Most test suites import the Worker from source and no test contacts BFL or production storage. The agent instructions are [`AGENTS.md`](AGENTS.md), the code conventions [`CONVENTIONS.md`](CONVENTIONS.md) and the architecture rules [`ARCHITECTURE.md`](ARCHITECTURE.md).
