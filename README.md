# FLUX Person Compose

Private BFL backend for the conversational ChatGPT plugin. The creative workflow
runs in chat; the website only configures the user's API key.

See [ARCHITECTURE.md](ARCHITECTURE.md) for layer boundaries, ports and the complete source map.

## Source files

| File                            | Purpose                                                                |
| ------------------------------- | ---------------------------------------------------------------------- |
| `worker/core.js`                | MCP tools, BFL requests, boxes, generation history and result delivery |
| `worker/studio.html`            | Private API-key setup page, including its CSS and browser code         |
| `scripts/build.mjs`             | Builds one readable, self-contained Worker module                      |
| `tests/*.test.mjs`              | Focused Node test-runner suites with isolated mocks and fixtures       |
| `scripts/lib/memory-bucket.mjs` | Shared in-memory storage for tests and local preview                   |
| `scripts/preview.mjs`           | Local-only HTTP adapter with isolated temporary storage                |
| `.openai/hosting.json`          | Hosting identity and storage bindings; no secret values                |

`worker/index.js` and `dist/` are generated build outputs. Edit the modules under
`worker/domain`, `worker/application` and `worker/adapters`, or `studio.html`, then rebuild. The production Worker has no package dependencies.

## Development

```sh
npm install
npm run format
npm run format:check
npm run build
npm test
npm run validate
```

JavaScript, HTML, CSS and JSON use Prettier with the checked-in configuration.
Formatting tools are development-only dependencies.

## Tests

`npm test` rebuilds the Worker and runs all suites with Node's built-in `node:test`
library and strict assertions. Tests cover one behavior each and create fresh
storage and provider fixtures. Scoped mocks restore automatically after each test;
the suite never contacts BFL or production storage.

Suites under `tests/` cover application use cases, HTTP and MCP adapters, native
attachments, provider requests, layouts, generation, edits, result delivery,
architecture boundaries and deployment artifacts. Shared fixture builders live
in `tests/helpers/`. `npm run validate` runs only the artifact tests after a build.

Run `npm run build` before `npm run dev`. The local preview uses temporary
in-memory storage and cannot access production images or saved credentials.
Follow the hosting workflow for production publication; it checks and pushes the
source commit before packaging the matching build output.

## Runtime configuration

Set `CREDENTIAL_ENCRYPTION_KEY` through the hosted secret settings. BFL API keys
are entered privately through `/connect`, verified with BFL, and stored encrypted
per user. Do not place credentials in source, hosting manifests, logs or prompts.

Completed results include a private `result.view_url` pointing to
`/results/:draft_id/:request_id`, a mobile-friendly Studio detail page with an image
preview and explicit download link. `/image/:draft_id/:request_id` serves the stored
image inline; `/download/:draft_id/:request_id` remains the binary download. All
three routes enforce the signed-in user's draft ownership. Opening a result page
uses stored metadata and never submits or polls a BFL generation.

Chat attachment downloads accept HTTPS subdomains of `blob.core.windows.net` in
addition to the existing OpenAI file hosts. The hostname suffix includes a leading
dot to reject deceptive lookalikes; credentials, custom ports, fragments and
redirects remain blocked.
