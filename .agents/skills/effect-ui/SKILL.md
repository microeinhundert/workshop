---
name: effect-ui
description: Studio's playbook for writing, reviewing or refactoring the Site's frontend on Effect UI (@effect/ui, @effect/ui-kit, @studio/ui) - components, messages and commands, queries, server rendering and hydration, loading placeholders, testing with TestHost - and the effect/http endpoints that already exist (RPC, MCP).
---

# Effect UI playbook (Studio)

A path without a package prefix (`src/…`, `tests/…`, `#src/…`) is the Site's, under `apps/site/`; `node_modules/` is the repository root's. Read the installed documentation first, since it matches the installed version and wins over this file: `node_modules/@effect/ui/AGENTS.md` and `ai-docs/src/10_ui/` (one runnable example per topic, `index.md` for the rules), `node_modules/@effect/ui-kit/AGENTS.md` and `ai-docs/`, then the source under `node_modules/@effect/ui/src/`. Which kit component or `@studio/ui` primitive to build on before hand-writing a widget is [`.agents/rules/effect-ui.md`](../../rules/effect-ui.md); how the Studio composes its pages is [`apps/site/ARCHITECTURE.md`](../../../apps/site/ARCHITECTURE.md) ("Client data layer", "Effect UI pages"). The Effect-side patterns (commands as `Command.Service`, `Effect.run*` placement, layers) are in the [`effect`](../effect/SKILL.md) playbook; this file does not repeat them.

Effect UI requires `strict` and `exactOptionalPropertyTypes`. There is no JSX: code is plain `.ts` view functions, and a `.tsx` file does not compile.

## Components, messages and commands

- A component is declared with `Html.component({ message, model, name, … }).make({ init, update, view })` (`@effect/ui/html`): Schemas for props, Model, messages and events, pure `init`, `update` and `view`. The Model holds the component's own state only, never fetched data (`ai-docs/src/10_ui/10_basics.ts`, `27_state-ownership.ts`). Example: `src/features/connections/ui/connection/connection.ts`.
- One component per module (`studio/one-component-per-file`); the rest of a module's UI is view functions in CapitalCase taking `h: Html.H<Msg>` (`src/features/generations/ui/group-folders/group-folders.ts`, `21_view-functions.ts`). A child is declared with the parent's `h`: `Child(h, { key, props, onEmit })`; a parent passes state down as props and hears the child's `events`, and restarts a child by changing its key. Two children of one component need their own keys (`index.md`, "Composing components").
- Message tags are past-tense facts (`past-tense-messages`); a parent's message for a child's event is named for the event and then the child (`child-named-messages`). See the house rules listed in the `effect` playbook.
- Side effects are Commands (and Subscriptions) the runtime runs. A command that reaches a service or declares `invalidates`, `optimistic` or `writes` is a `Command.Service` in its issuer's module or the slice's `client/` directory; `Command.make` is for a body that needs nothing else (`packages/ui/src/primitives/preview-image/preview-image.ts`). A shared write is a service method with one command per issuer (`src/features/results/client/favorite-choice.ts`).
- Reusable interactive widgets are `@effect/ui-kit` components wrapped once in `packages/ui/src/primitives/` (`modal/modal.ts` wraps `Dialog`); motion is `Motion` of `@studio/ui`. Styles are CSS modules beside the component, using only the design tokens of `@studio/ui`; class names are typed from generated typings.
- Components never run `Effect.run*` and never read the DOM; only the primitives and the boot modules do (`no-effect-run-in-components`, `no-dom-outside-primitives`).

## Queries

- Remote data is a `Query.Service` over `StudioRpcClient`, declared once each in the slice's `client/` with its `error` Schema, `staleTime` and one `toLayer` (`src/features/connections/client/connection-queries.ts`). The page component lists them in `queries`; commands refresh them through their invalidation tags (`src/shared/rpc/client/query-tags.ts`), not by hand (`index.md`, "Loading data").
- A feature implementation is attached with `static readonly layer = this.toLayer(…)`; tests attach a stub with the declared service's `toLayer(fn)` (`GetNote.toLayer(fn)` in `ai-docs/src/10_ui/50_testing.ts`).
- A search, filter or cursor that belongs to the address is route state (`Router`, `ai-docs/src/10_ui/35_url-state.ts`), decoded with the page query's Schema in `StudioRoute` (`src/app/ui/studio-route.ts`).

## Server rendering and hydration

- The server renders every page with `HtmlServer.renderToHtml` per request under a fixed `Router.static` and fills the document template with `HtmlServer.document` (`src/app/http/effect-ui-pages.ts`, `src/app/ui/studio-ssr-document.ts`; `ai-docs/src/10_ui/40_server-rendering.ts`). The render settles the queries and ships their values in the page's state, so the browser makes no request on load.
- The browser hydrates the same component with the same props plus the server's state (`HtmlHydrate.hydrateEffect`, `src/app/ui/studio-hydrate.ts`; `45_hydration.ts`). `src/app/ui/hydrate-entry.ts` waits for the first paint (`afterFirstPaint`) and then loads the hydrating program from its own chunk. Root props the URL cannot give back are shipped with `includeProps` and read with `HtmlHydrate.decodeProps`; the rest come from the `Router.props` fallback (`src/app/ui/studio-hydration-props.ts`).
- Server-only differences are declared, not branched: a layer that is always asynchronous on the server is provided with `server: false` (`Component.provide`; `GroupComposition`), a mount does not run on the server.

## Loading placeholders

No `…Skeleton` components (`studio/no-skeleton-components`). A component draws its own loaded markup from stand-in values while it loads, so nothing moves when the data arrives:

1. The Model holds no fetched data; a pure function maps the query's `AsyncResult` to the props of a presentational view, a `Data.TaggedEnum` with one case per visible state (`Listed`, `Empty`, `Failed`).
2. While nothing is loaded, `Placeholder.of` shows values built by `Placeholder.make` from the query's own success Schema, inside a `Loading.Region` with its label (`packages/ui/src/primitives/loading/loading.ts`, `placeholder/`), each leaf in `Loading.Text`, `Loading.Image`, and so on.
3. While loaded content is fetched again, pass `isWaiting`: the region is busy but live, so focus and presses keep working.
4. A typed failure maps to its copy and shows only while no page was ever loaded; an empty listing shows explicit empty copy.

Worked in `src/features/generations/ui/groups-page/groups-page.ts` and `group-folders/group-folders.ts`; the full pattern is in ARCHITECTURE.md, "Loading, failure and empty states".

## Testing with TestHost

Test files are of one kind each (`studio/effect-ui-test-file-kind`), beside the module's plain `.test.ts` (SSR views and axe checks): logic as a `Story` (`<module>.story.test.ts`), the view as an `HtmlScene` (`.scene.test.ts`), a tree on a host as an `HtmlPlay` (`.play.test.ts`) (`ai-docs/src/10_ui/50_testing.ts`).

- `TestHost.layer()` goes beneath the app layers with `Layer.provideMerge`, so the tree and the layers share its host (`test-host-beneath-app-layers`; `tests/helpers/studio-app-at.ts`). Mounts do not run in `TestHost`: assert a mount's arguments with `expectMount` (and `assertNoMount` of `@studio/test-kit/scene-mounts.ts` for its absence).
- A play waits through its steps and `play.expect`, which retry until the view matches. A harness that drives a tree without a view waits with `settledRuns` (`tests/helpers/settled-runs.ts`).
- Queries are stubbed by their `toLayer(fn)`; RPC-backed pages use the in-process client (`tests/helpers/studio-client-layer.ts`). Time is `TestClock` (`effect/testing`), never real sleeps.
- Render helpers: `@studio/test-kit/rendered-view.ts` (a view function rendered as a page does) and `server-markup.ts`; accessibility is `accessibilityViolations` of `@studio/test-kit/accessibility.ts`; a flow belongs in `apps/browser-tests/` (`verify`, `e2e`).

## effect/http today

Two endpoints are already `effect/http`: the RPC server (`src/app/rpc/rpc-server.ts`, `RpcServer.toHttpEffect` on `HttpRouter`) and the MCP server (`src/app/mcp/mcp-server.ts`, `effect/ai`). Their patterns are in the [`effect`](../effect/SKILL.md) playbook and its `references/official-platform.md`. The page, form and file routes, their middleware and their response helpers are described in `apps/site/ARCHITECTURE.md` ("Web layer"); this section grows with them.
