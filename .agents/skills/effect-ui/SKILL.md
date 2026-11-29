---
name: effect-ui
description: Studio's playbook for writing, reviewing or refactoring the Site's frontend on Effect UI (@effect/ui, @effect/ui-kit, @studio/ui) - components, messages and commands, queries, server rendering and hydration, loading placeholders, testing with TestHost - and the effect/http endpoints that already exist (RPC, MCP).
---

# Effect UI playbook (Studio)

A path without a package prefix (`src/…`, `tests/…`, `#src/…`) is the Site's, under `apps/site/`; `node_modules/` is the repository root's. Read the installed documentation first, since it matches the installed version and wins over this file: `node_modules/@effect/ui/AGENTS.md` and `ai-docs/src/10_ui/` (one runnable example per topic, `index.md` for the rules), `node_modules/@effect/ui-kit/AGENTS.md` and `ai-docs/`, then the source under `node_modules/@effect/ui/src/`. Which kit component or `@studio/ui` primitive to build on before hand-writing a widget is [`.agents/rules/effect-ui.md`](../../rules/effect-ui.md); how the Studio composes its pages is [`apps/site/ARCHITECTURE.md`](../../../apps/site/ARCHITECTURE.md) ("Client data layer", "Effect UI pages"). The Effect-side patterns (commands as `Command.Service`, `Effect.run*` placement, layers) are in the [`effect`](../effect/SKILL.md) playbook; this file does not repeat them.

Effect UI requires `strict` and `exactOptionalPropertyTypes`. There is no JSX: code is plain `.ts` view functions, and a `.tsx` file does not compile.

## Components, messages and commands

- A component is declared with `Html.component({ message, model, name, … }).make({ init, update, view })` (`@effect/ui/html`): Schemas for props, Model, messages and events, pure `init`, `update` and `view`. The Model holds the component's own state only, never fetched data (`ai-docs/src/10_ui/10_basics.ts`, `27_state-ownership.ts`). Example: `src/pages/connect/connection-page/connection-page.ts`.
- One component per module (`studio/one-component-per-file`); the rest of a module's UI is view functions in CapitalCase taking `h: Html.H<Msg>` and at most one `options` object typed by an `…Options` interface, as the kit's do (`Button(h, { element, props, onPress })`): `props`, the `on…` messages, `element`, `key`, `parts` and named content, never a positional parameter after `h`, which holds for a camelCase helper that takes `h` first and returns a list of children or a function as well (`studio/view-function-options`; `src/features/generations/ui/group-folders/group-folders.ts`, `21_view-functions.ts`). A stateful component is a directory `<c>/`: `<c>.ts` (definition, `update`, `view`, Commands, Mounts), `<c>-messages.ts`, `<c>-state.ts`, `<c>-props.ts`, `<c>-queries.ts`, `<c>-stand-in.ts`, `<c>-<part>.ts` and `<c>.module.css`, with every schema of the directory in `<c>-messages.ts` (`studio/component-file-kind`; `src/pages/groups/group-page/`). A child is declared with the parent's `h`: `Child(h, { key, props, onEmit })`; a parent passes state down as props and hears the child's `events`, and restarts a child by changing its key. Two children of one component need their own keys (`index.md`, "Composing components").
- Pages follow the URL, not the feature (`node_modules/@effect/ui/AGENTS.md`, "Organizing an app": "Keep one file per route in `pages/`, in folders that mirror the URL"; "Pages import features, shared components and queries, and none of them imports pages"). A page is a component directory named `<name>-page/` under `src/pages/<static segments of its route>/`, its component `<Name>Page`: `/groups/:draftId/:requestId` is `src/pages/groups/group-page/group-page.ts`. Only the app shell (`src/app/`) and the tests import a page, a page never imports another page, and nothing outside `src/pages/` is named `…Page` (`studio/page-placement`); `src/pages` is a layer above the features and below `src/app` (`site/hexagonal-architecture`). The layout of every page is in ARCHITECTURE.md, "Dependency boundaries".
- Message tags are past-tense facts (`past-tense-messages`); a parent's message for a child's event is named for the event and then the child (`child-named-messages`). See the house rules listed in the `effect` playbook.
- Side effects are Commands (and Subscriptions) the runtime runs. A command that reaches a service or declares `invalidates`, `optimistic` or `writes` is a `Command.Service` in its issuer's module or the slice's `client/` directory; `Command.make` is for a body that needs nothing else (`packages/ui/src/primitives/preview-image/preview-image.ts`). A shared write is a service method with one command per issuer (`src/features/results/client/favorite-choice.ts`).
- Reusable interactive widgets are `@effect/ui-kit` components wrapped once in `packages/ui/src/primitives/` (`modal/modal.ts` wraps `Dialog`); motion is `Motion` of `@studio/ui`. Styles are CSS modules beside the component, using only the design tokens of `@studio/ui`; class names are typed from generated typings.
- Components never run `Effect.run*` and never read the DOM; only the primitives and the boot modules do (`no-effect-run-in-components`, `no-dom-outside-primitives`).

## Queries

- Remote data is a `Query.Service` over `StudioRpcClient`, declared once each in the slice's `client/` with its `error` Schema, `staleTime` and one `toLayer` (`src/features/connections/client/connection-queries.ts`). The page component lists them in `queries`; commands refresh them through their invalidation tags (`src/shared/rpc/client/query-tags.ts`), not by hand (`index.md`, "Loading data").
- A feature implementation is attached with `static readonly layer = this.toLayer(…)`; tests attach a stub with the declared service's `toLayer(fn)` (`GetNote.toLayer(fn)` in `ai-docs/src/10_ui/50_testing.ts`).
- A search, filter or cursor that belongs to the address is route state (`Router`, `ai-docs/src/10_ui/35_url-state.ts`), decoded with the page query's Schema in `StudioRoute` (`src/routes/studio-route.ts`).

## Server rendering and hydration

- The server renders every page with `HtmlServer.renderToHtml` per request under a fixed `Router.static` and fills the document template with `HtmlServer.document` (`src/app/http/effect-ui-pages.ts`, `src/app/ui/studio-ssr-document.ts`; `ai-docs/src/10_ui/40_server-rendering.ts`). The render settles the queries and ships their values in the page's state, so the browser makes no request on load.
- The browser hydrates the same component with the same props plus the server's state (`HtmlHydrate.hydrateEffect`, `src/app/ui/studio-hydrate.ts`; `45_hydration.ts`). `src/app/ui/hydrate-entry.ts` waits for the first paint (`afterFirstPaint`) and then loads the hydrating program from its own chunk. Root props the URL cannot give back are shipped with `includeProps` and read with `HtmlHydrate.decodeProps`; the rest come from the `Router.props` fallback (`src/app/ui/studio-hydration-props.ts`).
- Server-only differences are declared, not branched: a layer that is always asynchronous on the server is provided with `server: false` (`Component.provide`; `GroupComposition`), a mount does not run on the server.

## Loading placeholders

No `…Skeleton` components (`studio/no-skeleton-components`). A component draws its own loaded markup from stand-in values while it loads, so nothing moves when the data arrives:

1. The Model holds no fetched data; a pure function maps the query's `AsyncResult` to the props of a presentational view, a `Data.TaggedEnum` with one case per visible state (`Listed`, `Empty`, `Failed`).
2. While nothing is loaded, `Placeholder.of` shows values built by `Placeholder.make` from the query's own success Schema, inside a `LoadingRegion` with its label (`packages/ui/src/primitives/loading/loading.ts`, `placeholder/`), each leaf in `LoadingText`, `LoadingImage`, and so on.
3. While loaded content is fetched again, pass `isWaiting`: the region is busy but live, so focus and presses keep working.
4. A typed failure maps to its copy and shows only while no page was ever loaded; an empty listing shows explicit empty copy.

Worked in `src/pages/groups/groups-page/groups-page.ts` and `group-folders/group-folders.ts`; the full pattern is in ARCHITECTURE.md, "Loading, failure and empty states".

## Testing with TestHost

Test files are of one kind each (`studio/effect-ui-test-file-kind`), beside the module's plain `.test.ts` (SSR views and axe checks): logic as a `Story` (`<module>.story.test.ts`), the view as an `HtmlScene` (`.scene.test.ts`), a tree on a host as an `HtmlPlay` (`.play.test.ts`) (`ai-docs/src/10_ui/50_testing.ts`).

- `TestHost.layer()` goes beneath the app layers with `Layer.provideMerge`, so the tree and the layers share its host (`test-host-beneath-app-layers`; `tests/helpers/studio-app-at.ts`). Mounts do not run in `TestHost`: assert a mount's arguments with `expectMount` (and `assertNoMount` of `@studio/test-kit/scene-mounts.ts` for its absence).
- A play waits through its steps and `play.expect`, which retry until the view matches. A harness that drives a tree without a view waits with `settledRuns` (`tests/helpers/settled-runs.ts`).
- Queries are stubbed by their `toLayer(fn)`; RPC-backed pages use the in-process client (`tests/helpers/studio-client-layer.ts`). Time is `TestClock` (`effect/testing`), never real sleeps.
- Render helpers: `@studio/test-kit/rendered-view.ts` (a view function rendered as a page does) and `server-markup.ts`; accessibility is `accessibilityViolations` of `@studio/test-kit/accessibility.ts`; a flow belongs in `apps/browser-tests/` (`verify`, `e2e`).

## effect/http today

`effect/http` serves every route of the Worker: one `HttpRouter.toWebHandler` in `src/app/worker.ts` builds the router once per isolate, and the controllers (`src/app/http/*-controller.ts`, `src/app/mcp/mcp-server.ts`) register their routes on it as layers (`studioRouter` in `studio-router.ts`). The patterns of the platform are in the [`effect`](../effect/SKILL.md) playbook and its `references/official-platform.md`; `apps/site/ARCHITECTURE.md` ("Web layer") describes the layer as a whole.

### Routes

- **The route table.** `src/shared/routes/route-pattern.ts` builds a route with `get` or `post` from a pattern: `:name` is a variable (one segment, no `/` or `.`), `*name` the wildcard, and a trailing `(/)` an optional trailing slash. A route holds its method, its `source` pattern (the label of its logs), its `paths` and the `href` that prints it, and `studioRoutes` (`src/shared/routes/studio-routes.ts`) names every route by the controller that owns it, so links, forms, redirects and the RPC client print their URLs from it and no component writes a path.
- **Strict matching.** The router runs on `FindMyWay.strictConfig` (`ROUTER_CONFIG` in `src/app/http/studio-route.ts`), so case, trailing slashes and repeated slashes mean something. Under it `HttpRouter.add('POST', '/rpc', …)` does not match `/rpc/`, and the RPC client posts to `/rpc/`, so a pattern with `(/)` registers both paths.
- **Registering a route.** `studioRoute(route, handler)` (`src/app/http/studio-route.ts`) registers the handler under every path of the route with its method; a `GET` route answers `HEAD` too. The handler is a program that `runStudioProgram` or `runOperatorProgram` (`effect-boundary.ts`) wraps: typed failures become error responses in one exhaustive place, a defect becomes the reported, correlated 500.
- **User actions.** `userAction(route, build)` (`user-action.ts`) is the handler of a page, form or file route that needs a signed-in user: it resolves the viewer first, reads the URL, the route parameters, the submitted form (`request-form.ts`) and a CSP nonce, builds the program from them and runs it as the viewer, with the page policy of the nonce on the response. The pages, forms and files controllers go through it. The RPC route resolves the viewer itself and runs under `runStudioProgram`, the operator routes run under `runOperatorProgram` without a viewer, the assets are public, and the MCP server registers its own routes.
- **Global middleware.** `studioMiddleware` (`studio-middleware.ts`, `HttpRouter.middleware(…, { global: true })`) wraps every request, outermost first: the request log (`studio_request`, with method, status and duration), the defect report, cross-origin protection for unsafe methods and the answer to a request no route matched.
- **Route misses.** `routeMissResponse` (`route-misses.ts`) answers a request no route matched: a plain-text 404 for a path the Worker does not serve, a 405 that lists the methods allowed for a path it serves with others. It matches as the router does, with `GET` routes answering `HEAD` and a wildcard route answering at its bare prefix (`/assets` for `/assets/*`), so a miss never contradicts the router.
- **Pages.** `pages-controller.ts` registers the pages through `userAction`; `effect-ui-pages.ts` renders the URL with `HtmlServer.renderToHtml` and returns an `HttpServerResponse`, answering a redirect or the 404 before it renders (`routeAnswer`).
