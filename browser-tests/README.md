# Browser tests

A CLI that runs the Studio Site locally for browser testing: the Site's dev server with the mock sign-in, and a stand-in that answers every outbound request of the Worker, so no call reaches BFL and no credits are spent. It is development tooling: nothing here is a dependency of `site/` or part of what the Site publishes.

## Usage

The CLI runs TypeScript directly on Node.js 26 (see `site/.node-version`) and needs the Site's dependencies installed, because it starts the Site's own `vp dev`.

```sh
npm ci --prefix ../site
npm ci
npm run browser-tests -- serve            # the Site on http://localhost:5173
npm run browser-tests -- serve --port 5199
npm run check                             # format check, house lint rules, type check, tests
```

| Command | What it does                                                                                                                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `serve` | Starts the stand-in and the Site's dev server and prints the sign-in URL. Any key of at least 8 characters connects; every generation succeeds at once with the canned image. `Ctrl+C` stops both, with workerd. |

The dev server keeps its R2 state in `site/.wrangler/state`, the same directory `npm run dev` of the Site uses.

## How the Worker is kept off the internet

`src/site/site-overlay.config.ts` is the Vite configuration the dev server runs with: the Site's own `vite.config.ts` plus one plugin (`src/site/outbound-redirect-plugin.ts`). In the Worker's Vite environment the plugin prepends an import to `src/app/worker.ts`; the imported module replaces the Worker's global `fetch` with `redirectedFetch` (`src/site/outbound-redirects.ts`) before the application loads:

- a request to `bfl.ai` or one of its subdomains goes to the stand-in with the same method, headers, body, path and query;
- a request to `oaiusercontent.com` or one of its subdomains (chat attachments) goes to the stand-in below `/chat-files`;
- a request to any other host is refused.

The Site's source and its `dev` and `build` scripts are untouched, so the BFL client, its URL guard and its key header run exactly as they ship. `@cloudflare/vite-plugin` exposes no outbound hook of its own (issue #11 records the investigation).

The stand-in (`src/site/stand-in-server.ts`) listens on a free loopback port and serves:

| Routes                                                                | Module                               | Answers                                                                                                         |
| --------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `/v1/credits`, `/v1/flux-3-image`, `/v1/get_result`, `/results/:file` | `src/bfl/fake-bfl-routes.ts`         | Every key is accepted, every submission is a new job that is `Ready` at once, every result is the canned image. |
| `/chat-files/*`                                                       | `src/chat/fake-chat-files-routes.ts` | The canned image for every attachment.                                                                          |

The canned image is `assets/canned-result.png` (1024×768).

## Code rules

The package follows `site/CONVENTIONS.md` and lints with the Site's configuration and house rules, loaded from `../site` by `vite.config.ts`. The differences:

- Modules import each other through the package's subpath imports `#src/*` and `#tests/*` with the `.ts` extension, which Node resolves without a build step; there is no `@/` alias.
- `src/` is local tooling like the Site's `scripts/`: the CLI entry runs its own effects, and failures cross no wire.
- `tests/` mirrors `src/`: `tests/<path>/<module>.test.ts` tests `src/<path>/<module>.ts`.
- The exemptions, each with its reason, are `PACKAGE_EXEMPTIONS` in `vite.config.ts`.
