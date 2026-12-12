# The Site's frontend is rewritten on Effect UI, installed from a pinned snapshot

- Status: accepted
- Date: 2026-11-27
- Issue: #241 (part of #240)

## Context

The Site's pages are Remix 3 components (`remix/component`) that meet Effect only through the binding of `@microeinhundert/studio-ui`
(`useAtom`, `onEvent`, `mutate`, …), hand-written glue that keeps Effect programs in step with a component lifecycle
that knows nothing of them. [Effect UI](https://github.com/Effect-TS/ui) (`@effect/ui`, `@effect/ui-kit`) is a
frontend framework built on Effect itself: each component is an Elm Architecture program described with Schemas, its
side effects are Commands and Subscriptions the runtime runs, data comes from `Query`, services arrive as Layers, and
it ships server rendering, hydration, a router and test harnesses (`Scene`, `Play`, `ssr`). The backend already speaks
Effect end to end (`StudioRpcs` over `effect/rpc`), so the binding is the only seam between two models of the same
program.

Effect UI is experimental and not published to npm: its only distribution is the [pkg.pr.new](https://pkg.pr.new)
snapshot built for every commit. Every one of its exports is marked `@stability experimental`. The dependency policy
([Dependency policy](../../apps/site/AGENTS.md#dependency-policy)) allows only exact, stable releases.

## Decision

- The Site's frontend is rewritten in place in `projects/studio/apps/site` on Effect UI (#240). `@microeinhundert/studio-ui` becomes the Studio's design
  system on Effect UI; its Remix component binding is retired once no page uses it.
- `@effect/ui` and `@effect/ui-kit` are installed from pkg.pr.new, both pinned to one commit of `Effect-TS/ui` by its
  short SHA in an exact URL (`https://pkg.pr.new/Effect-TS/ui/@effect/ui@e0b7cec`), recorded with its integrity hash in
  `package-lock.json`. This is the one exception to the stable-releases rule. The root `package.json` overrides
  `@effect/ui` with the same URL, so `@effect/ui-kit`'s peer (`^0.0.0` in the snapshot) resolves to the pinned snapshot
  and one copy is installed. Both packages always move together to one new SHA, in a change of its own that passes
  `npm run check`.
- The Effect language service's `experimentalApiUsage` diagnostic is off (`@microeinhundert/typescript-config/base.json`), as
  `unstableApiUsage` already is: it flags every Effect UI call, so it carries no signal while the whole framework is
  experimental.
- Remix stays for HTTP only: `remix/router`, its middleware and responses serve the pages, files, forms, RPC and admin
  endpoints. Pages are rendered by Effect UI.

The exception ends when Effect UI publishes a release to npm: the next change after that moves both packages to the
latest stable release pinned exactly, drops the override and the URL dependencies, and marks this record superseded.
Until then, the pinned SHA moves only to pick up a fix or feature the rewrite needs.

## Consequences

- A snapshot is not semver: an update of the SHA can change any API. Each update reads the snapshot's `AGENTS.md`
  (`node_modules/@effect/ui/AGENTS.md`) and source as the documentation of what is installed.
- Server rendering is not streamed. `HtmlServer.renderToHtml` resolves the whole page within its render budget
  (500 ms by default) before the first byte is sent, so a slow query delays the page rather than streaming in later;
  the page's queries keep within that budget or render their fallback.
- `renderToHtml` and `HtmlServer.document` add no CSP nonce: head links carry none. The Site's document template
  writes every executable script and stylesheet tag itself, with the request's nonce, and Effect UI only fills its
  markup, head and state (`<script type="application/json">`, which is data and runs nothing).
- `Component.lazy` splits a page into its own chunk, but the client does not load the chunk before it hydrates: the
  server's markup of a lazy page is replaced by its fallback until the chunk arrives, and nothing preloads it for a
  page opened directly. A page a visit can land on is split off only when the performance budget shows no loss in
  LCP or CLS, and `@effect/ui` is never put into a vendor chunk of its own.
- Parity is measured, not asserted: screenshots of every page and state of `main` and its bundle sizes and Web Vitals
  are recorded before any page is replaced, and the rewrite must match them (#241).
