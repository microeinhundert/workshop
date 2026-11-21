# Studio architecture

The composition domain and application use cases are independent of HTTP, MCP,
BFL and Cloudflare. The composition root wires adapters into explicit ports.

## Effect runtime

The runtime uses Effect 4.1.5 and strict TypeScript 7. Application services are
`Context.Service` values constructed with `Layer.effect`; `studioLayer` checks the
use-case graph at compile time. Ports return typed Effects,
and use cases use `Effect.fn` and `Effect.gen`. Pure fallible domain operations
return `Result`, lifted with `Effect.fromResult` at the application boundary.
Expected errors are tagged unions; defects remain distinct from typed failures.

First-party `effect/http` provides the Fetch clients, response streams and
Schema body decoding; `effect/ai` (`McpServer`, `Tool`, `Toolkit`) serves MCP; `effect/rpc` serves the pages' data calls and `effect/reactivity` caches them in the browser; Remix is the web layer in front of both (see "Web layer"). `Schema` owns MCP input contracts, every tool output, the page
view models and persisted record decoding. `Result` represents pure validation and
recoverable per-item polling outcomes.

The Worker composes the application layer once per isolate (`createApplication` in
`app/worker.ts`, layers in `app/application-layer.ts` and `app/platform-layer.ts`): the use cases, the BFL and chat image adapters on `HttpClient`
(`FetchHttpClient.layer`), image normalization (`UprightJpegNormalizer` for the `ImageNormalizer` port of
`features/drafts/model/image-normalizer.ts`), scene face blurring (`SceneFaceBlur` for the `SceneFaceMask` port), preview rendering, `Aead`/`SecureRandom` on Web Crypto,
Effect's `Clock` and a microtask `Scheduler`. Remix actions run their programs on a `ManagedRuntime`
of that layer through the request's `EffectBoundary` (`app/request-boundary.ts`); the MCP and RPC routes run on
`HttpRouter.toWebHandler` sharing its memo map. Nothing
request-bound lives in that graph: each request provides only a `UserData` opener
bound to its Worker bindings and a `ConfigProvider.fromUnknown` over those bindings,
and inbound adapters open the signed-in user's R2 repositories and credential vault
from it (`asUser` in `app/lib/user-data.ts`, which every adapter reaches through `asViewer`, see Linked views). Use cases resolve these request-scoped ports per call, either through
`perCall` or by yielding the port inside each step, instead of capturing them when built. Time comes from `Clock`/`DateTime`, ids from
`SecureRandom`.

Configuration is read through `Config` against the request's provider
(`#src/shared/lib/credential-encryption-key.ts`): `CREDENTIAL_ENCRYPTION_KEY` is a `Schema.Redacted`
hex key of 32 or 64 digits. The credential vault receives the key read as an effect
bound to the request's provider and evaluates it only when it seals or opens a
credential, so the key stays `Redacted` until it is imported for AES-GCM and requests
that need no credential are unaffected by it. An absent or malformed key fails those
credential operations with `CredentialConfigurationError`; a malformed key's `ConfigError` cause
names the setting, never its value, and an absent key carries no cause.
The repositories are cheap objects over the request's bucket binding, so they are
opened per request rather than cached per user: a `LayerMap` keyed by user id would
keep request-derived bindings and the request's key in isolate state and needs idle
timers that Workers does not run between requests, for no saved I/O.

Observability: the runtime logs through `Logger.withLeveledConsole(Logger.formatJson)`,
one JSON line per entry, which Workers Logs indexes. Remix's `logger()` middleware logs every
request as `studio_request` with method, status and duration only. Remix actions
annotate their logs with method and route pattern and run in a `request` log span and a `Studio.request` span
(`Effect.annotateLogs`, `Effect.withLogSpan`, `Effect.withSpan`); the RPC route annotates method and route, and
MCP tool calls the tool name. Defects go to
`ErrorReporter`; its reporter logs `studio_request_defect` with the request id and the
allowlisted error type. `Metric` counters and timers (`#src/shared/lib/call-metrics.ts`)
measure tool calls by tool and outcome, and BFL provider calls by operation and outcome,
the latter by wrapping the provider ports at the composition root (`measuredGenerator` in
`features/generations/lib/measured-generator.ts` for the `Generator` port, `measuredKeyVerifier` in
`features/connections/lib/measured-key-verifier.ts` for the `KeyVerification` port). Every measured
call also writes one log line when it ends, `studio_tool_call` or `studio_provider_call`, with its
tool or operation, its outcome (`success`, `failure`, `interrupted`) and `durationMs`. The log is how
measurements leave the Worker: the hosting platform exposes Worker logs only, the metric registry
lives in the isolate, and no exporter runs because periodic export needs a background timer. Tracing
spans (`Effect.fn`, `Effect.withSpan`) are not exported either; they name the frames of Effect's
stack traces.

Domain events are a `Schema.TaggedUnion` per slice, carrying ids, statuses and counts only:
`ConnectionEvents` (`features/connections/model/connection-events.ts`: `ConnectionChanged`)
and `GenerationEvents` (`features/generations/model/generation-events.ts`: `GenerationSubmitted`,
`GenerationCompleted`, `GenerationDeleted`, `GroupProgressed`). Use cases publish them on their
slice's bus, an `EventBus` (`#src/shared/model/domain-events.ts`) backed by an unbounded `PubSub` per
application runtime (`domainEventBus` in `#src/shared/lib/domain-event-bus.ts`). The application's
buses also log every event (`loggedDomainEvents`): the bus writes the log line when the event is
published, in the publishing request and with that request's log annotations, so the runtime
keeps no subscriber fiber alive between requests.
Effects run only at the native Worker/DOM entry points. The foreign image codec
requires Promise callbacks, so that adapter bridges its reads with
`Effect.runPromiseWith` on the calling fiber's services (no separate runtime) and
buffers range reads in a per-source LRU `Cache` of storage blocks. Stored files are served
the same way: Remix reads them through Promise and stream callbacks that run on the
answering fiber's services. A per-isolate codec permit owns codec concurrency until work
finishes; a request waits a bounded time for it and then fails with its own typed failure. A request's
claim and finalization are masked against interruption. The provider operation
is interruptible and bounded to 30 seconds, including response decoding. Timeout
or interruption persists `Unknown` before cancellation is honored; paid requests
are never retried. Submission metadata is patched against the latest draft using
ETag-conditional writes, preserving concurrent prompt/reference/resolution edits.

Remix owns routing for every path, server rendering, component lifetimes and native forms.
Hydrated components use closure state and `handle.update()`. Component abort signals
own Effect polling fibers; Remix owns frame requests. Pagehide disposes the runtime
and back/forward cache restoration performs a safe fresh GET. Bounded HTTP
response streams release on success, failure, timeout and interruption. Native R2
result streams remain usable by the HTTP response and original download route.

## Web layer

One Remix router (`app/http/studio-router.ts`) serves every request the Worker receives. The typed route map
`studioRoutes` (`#src/shared/routes/studio-routes.ts`) names every path, grouped by the controller that owns it:

| Group      | Paths                                                           | Controller middleware                                     |
| ---------- | --------------------------------------------------------------- | --------------------------------------------------------- |
| `assets`   | `/assets/boot.js`, `/assets/studio.js`, `/assets/*file`         | none                                                      |
| `data`     | `POST /rpc` (and `/rpc/`)                                       | `requireChatGptUser`; delegated to the Effect RPC handler |
| `files`    | `/image/:draftId/:requestId`, `/download/:draftId/:requestId`   | `requireChatGptUser`                                      |
| `forms`    | `POST /actions/connection`, `POST /actions/disconnect`          | `requireChatGptUser`, `formData()`                        |
| `pages`    | `/`, `/generations`, `/connect`, `/batches/...`, `/results/...` | `requireChatGptUser`                                      |
| `platform` | `/mcp` (any method)                                             | none; delegated to the Effect handler                     |

Any other path gets the router's `defaultHandler`, a plain-text `Not found` 404. Links, forms and redirects build
URLs from the same map (`studioRoutes.pages.group.href(...)`).

Router middleware, in order (`app/http/studio-middleware.ts`):

1. `logger()` writes one line per request in a JSON format of method, status and duration only. Its `log`
   callback decodes the line with a Schema and logs `studio_request` through the application's Effect loggers, so
   no URL, path id or query reaches Workers Logs.
2. `cop()` rejects unsafe cross-origin browser requests (`Sec-Fetch-Site`, then `Origin`) with the typed
   `ForbiddenError` response. It replaces the hand-written same-origin check; `csrf()` is not used because Studio has
   no sessions. Non-browser callers without provenance headers (the platform's MCP calls) pass.
3. `csp()` generates the request nonce and sets the page policy on HTML responses. `render()` stamps the nonce on
   generated resources; `StudioDocument` receives it (`context.get(CspNonce)`) for its stylesheet link and boot script.
4. `auth()` with `chatGptUserScheme` resolves the Sites identity header `oai-authenticated-user-id`, decoded as the
   branded `Identifier`. A missing header is anonymous; a malformed one is an auth failure. `requireChatGptUser`
   (`requireAuth()`) answers anonymous requests with the 401 and malformed ids with the 400 of the typed failures.
   The platform owns `/signin-with-chatgpt`, `/signout-with-chatgpt` and `/callback`; Studio never routes them.
5. `render()` streams component pages. Its `assets` resolve the client entry id `STUDIO_CLIENT_SOURCE` (the
   `file:` id of `app/ui/client-components.ts`) to the deployed, versioned `/assets/studio.js?v=…`; its `onError`
   reports rendering failures as defects.

`formData({ suppressErrors: true })` runs only on the `forms` controller. Form bodies are decoded with
`Schema.fromFormData`: `ConnectionFormSchema` in `features/connections/model/connection-request.ts` wraps the `ConnectionRequestSchema` of the
`Connect` RPC, and both the `forms` controller (through a `formDecoder` from `app/http/form-bodies.ts`) and the connection
component decode it. The connection forms are the only native forms: they are progressive enhancement, posting to the server
without JavaScript and calling the RPCs with it. Deletions and group refreshes need JavaScript and have no form.

**Effect boundary.** The Worker builds the router per request, because the request's bindings (storage and
configuration) are only known then; the router itself is cheap. `EffectBoundary` (`app/http/effect-boundary.ts`)
carries two runners that provide the request's services to programs on the shared runtime. `userAction` (`app/http/user-action.ts`) turns a
program builder into a controller action: it runs the program as the request's `Viewer` (the signed-in user and
the request's origin, through `asViewer`) in a
`Studio.request` span with the method and route pattern on its logs, maps typed failures to responses in one
exhaustive place (`errorResponse`) and defects to the reported, correlated 500. `serveStudio` wraps
`router.fetch` the same way, so anything a middleware throws also becomes the reported 500.

**Responses** come from Remix helpers: `context.render` for pages (headers via `SuperHeaders`),
`createRedirectResponse` for post-redirect-get, and `createFileResponse` for scripts and stored images. A stored
image is served as a file-like view of its R2 object: the storage ETag as a strong validator, `304` for a current
copy, single byte ranges (`206`, read from the buffered bytes), `HEAD`, `nosniff` and a `ContentDisposition` header.
A storage stream the response does not send (a `304`) is cancelled so its read is released.

**Platform endpoint.** `/mcp` delegates to the `effect/ai` MCP handler (`app/mcp/mcp-server.ts`), which
authenticates per operation: the platform lists MCP tools without a signed-in user. There is no JSON API; pages call
the Studio RPCs.

## RPC contract

`shared/rpc/studio-rpcs.ts` defines `StudioRpcs`, the `RpcGroup` Studio pages call. It is the `contract` role: it
lives in the Site's lowest layer, `src/shared`, so every slice's components can call it, yet describes its calls with the view schemas of every
slice (the one role allowed to span layers). Successes are the same view schemas the MCP tools present, and every
call fails with `StudioFailureSchema`. `GenerationRefSchema` (`#src/shared/model/identifiers.ts`) is also the MCP tools'
address parameter: it decodes `{draftId, requestId}` straight into a validated `GenerationRef`, so an id that is
not an identifier fails decoding (invalid parameters), and tools that add fields take `addressedInput({ … })`, a
`GenerationRef` carrying them. Records and views that name a generation spread the same `draftId`/`requestId`
fields, so a card, member, deletion or result answer is itself a `GenerationRef` in the browser and the model reads
the ids it passes back:

| RPC                | Payload                   | Success                                    |
| ------------------ | ------------------------- | ------------------------------------------ |
| `ListGenerations`  | optional `cursor`         | `GalleryPageSchema`                        |
| `GroupStatus`      | `GenerationRefSchema`     | `GroupStateSchema` (saved state)           |
| `GroupProgress`    | `GenerationRefSchema`     | stream of `GroupStateSchema` until settled |
| `ResultInfo`       | `GenerationRefSchema`     | `ResultInfoSchema`                         |
| `DeleteGeneration` | `GenerationRefSchema`     | `GenerationDeletionSchema`                 |
| `DeleteGroup`      | `GenerationRefSchema`     | `GroupDeletionSchema`                      |
| `Connect`          | `ConnectionRequestSchema` | `ConnectionStateSchema`                    |
| `Disconnect`       | none                      | `ConnectionStateSchema`                    |

The Remix `data` controller admits signed-in, same-origin callers (`requireChatGptUser`, `cop()`) and hands the
request with its `Viewer` (the user and the public origin) to the Effect handler (`app/rpc/rpc-server.ts`). Each
request runs `RpcServer.toHttpEffect(StudioRpcs)` with NDJSON framing in its own scope, so no fiber outlives the
response. The handlers (`app/rpc/rpc-handlers.ts`, `StudioRpcs.toLayer`) are one line each:
`asViewer(view(LINKED_VIEWS.…, payload))`, the linked view of their query or command (see Linked views).
`GroupProgress` is `streamAsViewer(followGroup(address))`: it forwards the generations module's `groupProgress`
stream and only links each group state; the module owns the cadence, cursor and end of following a group (see
Generation groups). `ListGenerations`, `GroupStatus` and `ResultInfo` are also exported as `Rpc` values, from which
the client declares the seeded page queries, and `Disconnect` for its payload schema in `LINKED_VIEWS`. Failures travel as
their tagged errors, without their `cause` (see Boundary validation and diagnostics); a defect is encoded by
`Schema.Defect({ excludeCause: true })`: its name and message, never a stack or the error it wraps.

## Linked views

`app/views/` is the one transport-neutral path from a Studio query or command to the view an inbound adapter answers
with. It sits in `app/` because it composes the application facade with the route map (it has the inbound role, so
it may import application, contract and presentation code), and it is shared by the MCP tools, the RPC handlers and
the page programs:

- `viewer.ts`: `Viewer`, the signed-in user and the public origin of the request, which every adapter provides
  (the Worker for RPC, `McpCaller` for MCP, `runStudioProgram` for pages and forms). `asViewer(program)` and
  `streamAsViewer(stream)` run Studio programs as the viewer's user (`asUser`/`streamAsUser`).
- `linked-views.ts`: `LINKED_VIEWS` maps each facade operation an adapter answers to its `LinkedView`: the schema of
  its input, taken from the contract it is called through (a tool's `parametersSchema` or an RPC's `payloadSchema`,
  so the input type is inferred and never restated; a view shared by an RPC and a tool decodes one contract's input,
  and the other contract's input must be assignable to it), the use case, which receives the decoded input as its
  domain shape (a `GenerationRef`, an `AttachmentRequest`, `CompositionChanges`, defaulted poll window and cursor),
  and its presentation on an origin. `view(linked, input)`
  runs one for the current viewer; `followGroup(address)` links each state of a group's progress stream.
- `view-links.ts`: builds every absolute Studio link of every view (result pages, group pages, downloads, preview
  images, and the result page's own `downloadUrl` and detail-sized `previewUrl`). Readiness uses the domain predicate `isGenerationReady`;
  gallery and history pages link their cards through one `linkCards`.
- `draft-image-loading.ts`: loads a read draft's reference image bytes.
- `page-hydration.ts`: `PAGE_HYDRATION`, the seed loader of each seeded page query (see Client data layer).

## Client data layer

The browser calls the contract through `StudioClient` (`shared/rpc/studio-client.ts`), an `AtomRpc.Service` over
`RpcClient.layerProtocolHttp` with `FetchHttpClient` and NDJSON. `shared/rpc/studio-queries.ts` declares the seeded
page queries once each, with `pageQuery(rpc, query)` (`shared/rpc/page-query.ts`) from the RPC's `Rpc` value: `galleryQuery` (`ListGenerations`, payload
`GalleryPosition`), `groupStatusQuery` (`GroupStatus`) and `resultInfoQuery` (`ResultInfo`). Each has an `atom`
family over its payload and a `seed(payload, loaded)`; its key is the RPC tag and the payload encoded as JSON
through the RPC's payload schema (field order, not construction order), and its codec the `AsyncResult.Schema` of
the RPC's success and `StudioFailure | RpcClientError`. The gallery's newest page is the payload without a cursor;
the payload is `GalleryPositionSchema` (`{ cursor?: non-empty string of at most 4096 characters }`, also the
`compose_generations` parameters and, with `draftId`, the `compose_history` parameters), and the gallery page
decodes its URL query straight into it (`decodeQuery` in `app/http/search-params.ts`, `Schema.fromURLSearchParams`),
so an empty or oversized `?cursor=` is a 400 and nothing else encodes "no cursor". The
stream atom `groupProgressQuery(address)` is not seeded. The gallery, group status and group progress queries carry the reactivity key `generations`; the delete
mutations invalidate it, so the gallery and group refetch after a deletion and the progress stream restarts.

**Server seeding.** Seeded queries are `Atom.serializable` with `skipInitialRun`. The contract cannot import `app/`,
so the seed loader is supplied there: `PAGE_HYDRATION` (`app/views/page-hydration.ts`) pairs each page query with the
linked view its RPC handler answers with, runs that view for the payload and dehydrates it with the query's `seed`
(`Hydration.dehydrate` of a value atom with the query's key and codec). Page programs only ask
`PAGE_HYDRATION.gallery(position)`, `.group(address)` or `.result(address)` for their `hydration` prop and never name
a key or a presenter; `tests/app/views/page-hydration.test.ts` checks that a seed equals the RPC's answer. In the browser the
dehydrated atoms are hydrated into the page registry before the component subscribes, so the query starts from the
server's result and the page makes no request on load.

**Component binding** (the workspace package `@studio/ui`, `packages/ui/src/`) is the only place components meet Effect:

- `page-registry.ts`: one `AtomRegistry` per page, disposed on `pagehide` (`app/ui/entry.ts`).
- `component-atoms.ts`: `useAtom(handle, { atom, initial, prepare })` returns a reader for the render function. The
  props select the atom; after commit (`handle.queueTask`, which never runs on the server) the component subscribes
  through the registry, re-renders with `handle.update()` on every value, switches atoms when new props select
  another (client navigation keeps the instance), and unsubscribes when `handle.signal` aborts. Until subscribed the
  reader returns `initial`. `useQuery` adds hydration and decodes the seed for the server render; `useState` gives
  a component its own state atom.
- `component-programs.ts`: a `ComponentProgram` is an `Effect<void, never, AtomRegistry>`. `onEvent(handle, name,
  program)` and `onSubmit(handle, program)` are Remix `on` mixins that run the program on the page registry,
  interrupted with the component (`handle.signal`); `onSubmit` cancels the navigation, clears the form and hands the
  program its `FormData`. Programs start synchronously (`Effect.runFork`), so `preventDefault(event)` inside one
  still cancels the browser default. `mutate` (`atom-mutation.ts`) runs an `AtomRpc` mutation to completion with
  its reactivity keys. Parents pass programs to their direct children as props (`onClose`,
  `onRefresh`); a capability that actions deep in the page need is offered through Remix component context
  (`handle.context.set` in a provider, `handle.context.get(Provider)` in the action) instead of a callback drilled
  through every level.
- `tracked-mutation.ts`: `useTrackedMutation(handle, describeFailure)` gives a component one tracked mutation. `run(mutation, input,
  succeeded)` performs an `AtomRpc` mutation through `mutate`, keeps the component busy until it settles, then
  records `describeFailure` of the cause it ended with (for the Studio, `causeFailureMessage`: a typed failure's
  message, or an unexpected-failure message after an interruption or a defect, so it never stays busy) or runs the
  success continuation; `read()` returns its
  `MutationProgress` (`@studio/ui/binding/mutation-progress.ts`, a `Schema.TaggedUnion` of `Idle`, `Busy` and
  `Failed { reason }`, so a busy-and-failed state cannot be represented),
  `reject(reason)` records a failure for an attempt refused on the page, `clearFailure` forgets the last failure
  (the Deletion flow clears it when its dialog closes), and `unlessBusy(program)` skips the program
  while a mutation is in flight. The connection page and the Deletion flow supply only the mutation, its payload
  and the continuation.
- `load-failure.ts`: `useLoadFailure(handle)` pairs a `useState` flag with an `onEvent(…, 'error')` mixin, so an
  image renders its fallback once it fails to load.
- `modal.ts`: a `createMixin` that shows its `<dialog>` host with `showModal()` while its argument is true, after
  commit; it never runs on the server.

**The Studio shell** (the Site's `src/shared/ui/`) builds the Studio's own components on the binding: the document
(`studio-document.tsx`, with `studio-sidebar.tsx`, `studio-brand.tsx` and the icons), `client-entry.ts` (the client
entry ids of hydrated components) and:

- `studio-mutation.ts`: `useStudioMutation(handle)` is `useTrackedMutation` with `causeFailureMessage`, the tracked
  mutation of a Studio RPC.
- `preview-image.tsx`: `<PreviewImage variant src alt placeholder?>` is every preview image (gallery cards, group
  members and the result figure, which also passes the image's `width` and `height`). It takes the preview URL the
  server presented, offers that view's renditions in `srcset`, sizes them with `previewSizes` and owns the fallback:
  the placeholder while there is no image, and a "Preview unavailable" note once the image fails to load.
  `preview-sizes.ts` is the one variant→`sizes` table; it builds the media conditions from the `@value`s of
  the UI kit's `breakpoints.module.css` (a CSS module exports them to scripts), so the hints switch at the breakpoints the
  layouts' stylesheets use.
- `page-frame.tsx`: `<PageFrameLayout notice topline width heading?>{content}</PageFrameLayout>` is every page's
  chrome; `<PageFrame result content topline width empty?>` composes it for a page that shows a query. It takes the page's
  query result (an `AsyncResult` with a `StreamFailure`), `content(value)` for the loaded value, the top line
  (`PAGE_TOPLINE.Section({ privacy, section })` or `PAGE_TOPLINE.Back({ privacy })`, the one "← Back to generations" link), the
  column width, an optional `heading` for pages whose heading does not depend on the value (the gallery and
  connection headings stay visible while loading or after a failure) and an optional empty placeholder
  (`{ placeholder, when }`, shown after the content). It owns the main
  landmark, the column, the top line, the footer and the page notice: `queryNotice` (`#src/shared/model/call-failure.ts`,
  beside `callFailureMessage` and the `CallFailure`/`StreamFailure` types; a `PageNotice` of `#src/shared/model/page-notice.ts`,
  which the connection notice extends)
  says the page is loading while nothing is known and reports a failed query in one place on every page, above
  the last loaded content when there is one. Its `role="status"` region stays rendered while empty (only its margin
  depends on content), so screen readers announce text that appears in it. Pages without a query (the connection
  page) render `PageFrameLayout` directly with no notice.

Pages: the gallery pages through `?cursor=` links (new props switch the query); the group page shows the latest of
its saved state and live progress (`latestGroupResult` in `model/group-display.ts` combines them into the one result
the frame shows), following progress while the group generates or after Refresh; the result page
reads `ResultInfo`; the connection page runs `Connect`/`Disconnect`. The **Deletion flow**
(`features/generations/ui/deletion-flow.tsx`) is mounted once per page that deletes (`<DeletionFlow page="gallery">`
around the page's `PageFrame`): it owns the selected target, the confirmation dialog (`delete-dialog.tsx`), the tracked
`DeleteGeneration`/`DeleteGroup` mutation and what follows a deletion (`leavesPage` in `model/deletion-target.ts`:
deleting a group from its own page returns to the gallery, every other deletion closes the dialog). Item actions
ask for a deletion with the `deletionRequest(handle, target)` mixin, which reads the flow from component context once
in setup and fails the render with a descriptive defect outside a `DeletionFlow`. Display logic (labels, states, notices) lives in
each slice's `model/` (`gallery-display.ts` and `group-display.ts` for generations, `connection-view.ts` for
connections, `file-labels.ts` and `prompt-notes.ts` for results). In-app links carry `data-rmx-prefetch="intent"`.

**Styling.** Every component styles itself with a CSS module next to it (`<component>.module.css`, one component
per `.tsx` file, or one family of components that share a name prefix, such as `PageFrame` and its parts). The design tokens (color, typography, spacing on a 4px grid, sizes, radius, elevation,
motion, layering) are custom properties in `@studio/ui/styles/tokens.module.css`, and component modules use only those
variables. Media queries name their viewport widths with CSS Modules `@value`s from
`@studio/ui/styles/breakpoints.module.css` (`@value tablet from '#breakpoints';` then `@media tablet`), imported through the
`#breakpoints` subpath import, which keeps the CSS `@value` imports short: the Site's `package.json` maps it to
`@studio/ui/styles/breakpoints.module.css`, the UI kit's to its own file. Two cascade layers order the shared rules: `@layer tokens, base;` (`tokens.module.css` and the element
defaults in `base.module.css`, scoped below the `<html>` classes `StudioDocument` sets); component rules stay
unlayered and so outrank both regardless of bundle order. `STUDIO_CSS` of `@studio/vite-plugins/css-modules` holds the one
`generateScopedName` (`[local]_[hash:6]`, hashed from the project-relative path) that the Worker build, the browser
build and Vitest (`test.css.modules.classNameStrategy: 'scoped'`) share, so server-rendered class names match the
stylesheet. `vite-css-modules` patches Vite's CSS module handling to export a default class map and writes
`<name>.module.css.d.ts` typings: an unknown class is a type error. The typings are generated, not committed
(`.gitignore`): `npm install` (`prepare`) and the `css:types` task run `npm run css:types` in the Site and in `@studio/ui`;
`lint`, `build` and `test` depend on it in `turbo.json`, and each package's `css:types` runs after those of its workspace
dependencies (`^css:types`), so the Site's type check sees the UI kit's typings. The plugin refreshes them on every dev and
build run.

## Hosting platform: ChatGPT Sites

Studio is a server-backed ChatGPT Site. The platform contract, from the Sites documentation and the official Sites plugin:

- **Runtime:** a Cloudflare Worker (128 MB per isolate, HTTP-based outbound connections only, no raw TCP). `src/` uses Web-standard and Workers APIs; Node.js runs only local tooling.
- **Artifact:** the platform runs the `build` package script and archives `dist/`. A server-backed Site must produce `dist/server/index.js`, an ES module whose default export has `fetch(request, env, ctx)`, and `dist/.openai/hosting.json`. Publishing saves a version tied to the Git commit, then deploys it.
- **Manifest:** `.openai/hosting.json` holds `project_id`, the binding names `d1` and `r2` (unused bindings are `null`; Studio uses `"r2": "BUCKET"`) and `capabilities`. Secrets never go into the manifest; hosted secrets are configured in the Site settings, and local values live in an untracked `.env` documented by `.env.example`.
- **Bindings:** R2 is reached through the Worker `env` (also importable as `env` from `cloudflare:workers`).
- **Identity:** private Sites admit only signed-in callers. Requests carry `oai-authenticated-user-id` (stable per Site; the key for user-owned data), `oai-authenticated-user-email` and optionally `oai-authenticated-user-full-name` (percent-encoded UTF-8 when `oai-authenticated-user-full-name-encoding` is `percent-encoded-utf-8`). The platform owns `/signin-with-chatgpt`, `/signout-with-chatgpt` and `/callback`; sign-in requires top-level navigation. Studio never implements these routes and authorizes every operation server-side. Automated callers use `OAI-Sites-Authorization: Bearer <token>` and carry no identity.
- **MCP:** with `"mcp"` in `capabilities`, the platform creates a private plugin for the owner and refreshes its tools from `POST /mcp` on each publish. The endpoint is stateless JSON-RPC, preferring protocol `2026-07-28` (`server/discover`, `tools/list`, `tools/call`); the platform authenticates callers and forwards the identity headers. Studio serves only that protocol (see [MCP server](#mcp-server)).
- **Local development:** the official toolchain is Vite with `@cloudflare/vite-plugin` (workerd via Miniflare, local R2) plus a `sites()` Vite plugin that emulates ChatGPT sign-in and copies the manifest into `dist/`.

### Build and local runtime

Studio uses the official toolchain through Vite+ (`vite.config.ts`):

- `@cloudflare/vite-plugin` runs `src/app/worker.ts` in its `server` environment with the bindings from `.openai/hosting.json` (`r2_buckets` for `BUCKET`). `nodejs_compat` is not enabled because `src/` never imports Node.js modules. `vp build` writes the Worker to `dist/server/index.js` (plus the generated `wrangler.json`, source map, `.vite/license.md` with the bundled packages' licenses, and under `assets/` the stylesheet Vite emits for the Worker environment's own CSS module imports, which no response references because pages link the embedded browser stylesheet); `vp dev` serves the same Worker in workerd with a local R2 bucket persisted under the untracked `.wrangler/`.
- `sites()` comes from the workspace package `@studio/sites-vite-plugin` (`packages/sites-vite-plugin/`), the official Sites plugin's behaviour rebuilt on Effect (provenance in its `README.md`). In `vp dev` it emulates ChatGPT sign-in on loopback: `/signin-with-chatgpt?return_to=/` signs in as `local_seedy` and the identity headers are injected on later requests. After `vp build` it copies the manifest to `dist/.openai/hosting.json`.
- Vitest loads neither plugin: unit tests import the Worker from source in Node with `MemoryBucket` (`#tests/helpers/memory-bucket.ts`) as the R2 stand-in.

**Browser assets are embedded in the Worker.** `studioAssets({ entries: BROWSER_ENTRIES })` of the workspace package `@studio/vite-plugins` (`packages/vite-plugins/src/studio-assets.ts`) serves the virtual `studio:assets` module: an in-memory Vite build (`browser-bundle.ts` of that package, its output selected and hashed by `bundle-output.ts`) of the browser entries `BROWSER_ENTRIES` in `vite.config.ts` (`src/app/ui/entry.ts`, `src/app/ui/client-components.ts`, and `#src/shared/ui/studio-document.tsx` so that server-only components' styles are included) with `cssCodeSplit: false` and `preserveEntrySignatures: 'exports-only'` (the boot script imports the hydrated components from the Studio entry's exports). It emits one content-hashed stylesheet (`studio-<hash>.css`) of every CSS module the entries import, and the Worker serves it and the shared chunks below `/assets/`. The deploy is therefore the single `dist/server/index.js` module. The Sites documentation states the server-backed contract only as that module and the manifest, and the official Worker ESM starter tells Sites to embed assets in the Worker rather than ship standalone files. The official Vinext starter additionally emits `dist/client` with a `wrangler.json` `assets` directory, but no Sites reference documents that this configuration is honored for custom Worker builds, so Studio does not rely on it.

## Dependency boundaries

Source layers depend only downward: `src/shared` → `features/connections` → `features/drafts` → `features/generations` → `features/results` → `src/app`. Below every layer sit the workspace packages the Worker bundles: [`@studio/ui`](../../packages/ui/README.md) (the component binding and the design system, which imports nothing but Effect and Remix). The Site's `src/shared` holds what no single slice owns: identity, image schemas and the failure catalog in `model/`, the kernel in `lib/`, the storage and HTTP adapters in `api/`, the route map in `routes/`, the Studio shell in `ui/`, and the RPC contract in `rpc/`, which names the slices' views. Within a slice:

- `model/` holds domain types, invariants, the schemas of the slice's concepts and the slice's ports; it imports Effect, lower models and the shared kernel (`src/shared/lib/`) only. Pure functions (guards, `Result` validations, projections) are domain code and live here even when only `lib/` calls them. A port belongs to the lowest slice that uses it (`Credentials` to connections, `Images` and `Attachments` to drafts), since higher slices may import it. `src/shared/model/` keeps only what no single slice owns: identity, the failure catalog (`studio-failures.ts` with `failure-fields.ts`, `attachment-errors.ts` and `bfl-errors.ts`, which the `StudioFailure` union needs), the domain event bus contract, the result store port shared by generations and results and the image and asset schemas the ports speak (`images.ts`, `stored-asset.ts`). Provider statuses and responses belong to generations (`features/generations/model/provider-outcome.ts`), output resolutions to drafts (`features/drafts/model/resolution.ts`).
- `lib/` holds Effect services and use cases; it depends on ports, never on adapters. `src/shared/lib/` is the kernel: small Effect helpers every layer may use (`domain`, `io`, the domain event bus, call metrics). `src/app/lib/` holds the application facade (`StudioService`) and the per-user port opener (`UserData`, `asUser`).
- `api/` holds outbound adapters and owns R2 paths, encryption, external requests and provider limits.
- `ui/` holds Remix components and styles; browser modules never import server-only `api/`, HTTP or MCP modules.
- `src/app/http`, `src/app/mcp` and `src/app/rpc` own inbound parsing, authorization, cross-origin protection and serialization; `src/app/worker.ts` is the composition root.

Lint enforces the layer order and the roles (`SITE_ARCHITECTURE` in `tooling/architecture.ts`, whose `PACKAGE_ROLES` give the modules of `@studio/ui` their roles, applied by the Site's rule `site/hexagonal-architecture`, the plugin `tooling/lint/site-plugin.ts` builds with [`@studio/architecture-lint`](../../packages/architecture-lint/README.md); `@studio/ui` lints its own `src/` with the same rule) and the `#src/` subpath imports (`eslint/no-restricted-imports` in the shared preset `STUDIO_LINT`, `packages/oxlint-config/src/studio-lint.ts`, which `scripts/vite/oxlint.ts` extends). `tests/tooling/architecture.test.ts` checks the bundled dependency graph, including the browser entry points and the modules of `@studio/ui` (by their `PACKAGE_ROLES`), and rejects circular production imports.

## Source map

| Area               | Source                                                                                 | Responsibility                                                                          |
| ------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Composition root   | `app/worker.ts`, `app/*-layer.ts`, `app/request-boundary.ts`, `app/r2-user-data.ts`    | Adapter selection, dependency layers and the Worker entry point                         |
| Application facade | `app/lib/`                                                                             | Stable entry point for the linked views and the HTTP actions                            |
| HTTP               | `app/http/`                                                                            | Remix router and middleware, Effect boundary, pages, forms and files                    |
| RPC                | `app/rpc/`, `shared/rpc/`                                                              | The pages' RPC contract, its handlers and the browser client                            |
| MCP                | `app/mcp/`                                                                             | `effect/ai` MCP server, tool definitions and content-tool results                       |
| Linked views       | `app/views/`                                                                           | Viewer, each query and command's linked view, Studio links, page seeds                  |
| Connections        | `features/connections/`                                                                | Credential validation, verification, encrypted storage and the setup page               |
| Drafts             | `features/drafts/`                                                                     | Draft revisions, reference ordering, image invariants, layouts and uploads              |
| Generations        | `features/generations/`                                                                | Submission, polling, generation groups, follow-up drafts, history and the gallery       |
| Results            | `features/results/`                                                                    | Original downloads, chunk recovery, previews and the result page                        |
| Shared             | `src/shared/`                                                                          | Identity, image schemas, storage ports and adapters, errors, kernel, route map, shell   |
| UI kit             | `@studio/ui`                                                                           | Component binding to Effect, design tokens and generic components                       |
| Build              | `vite.config.ts`, `scripts/vite/`, `@studio/vite-plugins`, `@studio/sites-vite-plugin` | Worker build, embedded browser assets, lint configuration and the local workerd runtime |

Source paths in the table are relative to `src/`, except `vite.config.ts`, paths that start with `scripts/` and the workspace packages (`@studio/*`, in `../../packages/`).

## Wire shapes

Use cases return domain values (records, `DateTime`, bytes); a schema in the owning slice's
`model/` encodes them at the boundary. `features/drafts/model/draft-views.ts` covers drafts
and read drafts, `studio-overview.ts` the Studio overview; `features/generations/model/gallery-views.ts`,
`group-views.ts` and `generation-views.ts` cover gallery and history cards, group pages,
submissions, poll outcomes, stored results and deletions; `features/results/model/result-views.ts`
covers result chunks (`data` holds the bytes as base64, `size` the result's total size in bytes) and the result page's `ResultInfoSchema`, whose details `PreviewService.resultInfo`
returns for the result page and its RPC. `app/views/view-links.ts` adds the absolute
Studio links (pages, downloads, preview images, the result page's `downloadUrl` and `previewUrl`) for every view
(`draft-image-loading.ts` loads reference image bytes); it is the one place that builds them, so no component builds a Studio file URL
(see Linked views). Each tool's `Tool.make` success schema
(`app/mcp/tool-definitions.ts`) owns its MCP `structuredContent`, which drops private fields such as
the BFL polling URL or a group's prompt. The RPCs answer with the complete view schemas; page programs
seed the same linked views into the page, so components work on each schema's `Type`.

## MCP server

`app/mcp/mcp-server.ts` exports `mcpRoutes`, an `effect/ai` `McpServer.layerHttpRequestScoped`
endpoint at `/mcp` for protocol `McpProtocol.v2026_07_28` only. Each POST runs its own server in
the request scope, so no fiber outlives the response; the registrations are built once with the
router. The protocol is stateless: every request carries the `MCP-Protocol-Version`, `Mcp-Method`
and (for `tools/call`) `Mcp-Name` headers and the client profile in `params._meta`; there is no
`initialize`. Requests carrying a browser `Origin` are rejected with 403, other methods with 405.

- **Tools** are `Tool.make` definitions (`tool-definitions.ts`): Schema parameters, the success
  schema, the failure union (`StudioFailure` plus `AuthenticationError`), the MCP hints as
  `Tool.Readonly`/`Destructive`/`Idempotent`/`OpenWorld` annotations, `Tool.Strict` for closed
  input schemas and `Tool.Meta` for `openai/fileParams`. `effect/ai` publishes their input and
  output JSON Schemas and decodes arguments; undecodable arguments become a JSON-RPC invalid-params error.
- **JSON tools** form a `Toolkit` registered with `McpServer.toolkit`: the success value becomes
  `structuredContent` and its JSON text the summary; a declared failure becomes an error result
  carrying its message.
- **Content tools** (`content-tools.ts`) register through `McpServer.addTool` and return a full
  `McpSchema.CallToolResult`: `compose_read` adds the reference images, `compose_result` and the
  group tools add resource links, `compose_result_chunk` keeps the base64 data out of its summary,
  and `compose_attach_image` reports failures with a machine-readable `structuredContent` error
  (`attachment-diagnostics.ts`, whose log annotations are Schemas too). The registration machinery they share
  lives in `content-tool.ts`, their image and resource-link content in `content-blocks.ts`.
- **Callers:** the global MCP middleware `callerMiddleware` (`mcp-caller.ts`) builds an `McpCaller`
  from each call's `HttpServerRequest` and the request's `UserData`: a runner for Studio programs
  as the request's `Viewer` (the signed-in user and the public origin, through `asViewer`). It measures the call on the tool metrics,
  annotates its logs with the tool name and logs its completion. `addTool` handlers cannot declare
  request-level requirements, so tools read the caller with `Effect.serviceOption`; a missing
  caller is a wiring defect. Defects never reach `effect/ai`, which would log the raw cause: `respond`
  turns a tool program's defect into an `OperationError`, and the middleware a plumbing defect into an
  `InternalError`, both after reporting it through `reportDefect` and naming only its request id.
- **Answers:** every tool answers with `respond(LINKED_VIEWS.…, input)` (`mcp-caller.ts`), the same linked
  views the RPC handlers and pages use (see Linked views). MCP keeps only what is MCP-specific: tool
  definitions, input decoding (content tools decode with the view's `input` schema), content blocks, summaries and the attachment diagnostics around
  `compose_attach_image`.
- **Tests** reach the wire through HTTP (`tests/helpers/tool-calls.ts` speaks the stateless
  protocol) and the published contracts through `McpTest.makeClient(studioTools, …)`.

## State ownership and validation

`Composition` owns role attachment, revisions and follow-up branching. `Generation`
owns lifecycle transitions, input snapshots and history/gallery summaries. Their
records are immutable `Schema.Class` values; `GenerationRecordSchema` stores them under their own field names.
Commands return a new record; all revision fields must validate before
committing any change. A card is a pick of its record (`summary()`), and its view schema narrows the nested `input`
to what the card shows (`input.prompt`; a history entry also `input.boxes` and `input.parent`), so the card keeps the
record's layout instead of copying fields out of the input. Absent optionals stay absent on the wire and in storage,
never `null`: a generation's and a group member's `error`, a generation's `cost` and `progress`, a draft's `parent`,
a group's `coverRequestId` and a page's `nextCursor` are `Option`s (`Schema.OptionFromOptionalKey`); a stored
result's `resultSourceUrl`, a poll's `retryAfterSeconds` (only while polling should continue), a rejected
attachment URL's `host` and the attachment failure log's `httpStatus` are optional keys. Storage pages carry their
next cursor as an `Option` under the name the views give it (`Page.nextCursor`).
`GenerationRef` (a `Schema.Struct`, so any value with validated draft/request IDs is one) groups validated draft/request IDs; `ReferenceImages` is an immutable collection that owns image
numbering (scene, person, then optional references), the `ref_image_N` tags and their validity; `ImageUpload` owns upload bytes and dimensions. Replacement
regions own the measured box instructions appended to a caption.

Each draft concept owns its schemas and rules in its own `features/drafts/model/` module:
`reference-images.ts` (the reference set, numbering, reference keys, purposes and capacity),
`image-role.ts`, `reference-budget.ts` (the combined byte budget),
`layout-rows.ts` (layout row validation), `bounding-box.ts` (the 0–1000 grid box), `face-box.ts` (the optional `faceBbox` of the `person_1` replacement row: only on that row, inside its `tgtBbox` within 20 grid units, at least 1% of the image), `composition-prompt.ts` (prompt validation),
`replacement-layout.ts` (provider prompt assembly), `flux-prompt-layout.ts` (the FLUX bounding-box layout line, without `faceBbox`), `image-header.ts` (PNG/JPEG header reading),
`image-size-limits.ts`, `image-upload.ts` (the validated upload), `resolution.ts`,
`composition-choices.ts`, `composition-outfits.ts`, `composition-fields.ts` (the stored draft fields, built on the
reference set; `generation-input.ts` picks its snapshot from them), `attachment-request.ts` (the attach tool input,
decoded into the request the use case takes) and `composition.ts` (the draft record, its `CompositionChangesSchema`,
revisions, branching and the attach checks that run before a download). The attachment adapter
`features/drafts/api/chat-image-source.ts` keeps the download itself; its file-input decoding, URL
policy, size limit, HTTP failure diagnostics, format check and normalization live beside it in
`attachment-file-binding.ts`, `attachment-url-guard.ts`, `attachment-download-limit.ts`,
`attachment-http-failure.ts`, `attachment-mime-guard.ts` and `upload-normalization.ts`. Normalization decodes every
pixel strictly (the validation) and stores an upright JPEG 95 in place of the original: the EXIF orientation is
applied, transparency becomes white, the ICC profile is kept unconverted and EXIF, XMP and IPTC are dropped
(`encodeUprightJpeg` in `src/shared/api/upright-jpeg.ts`, on the image opened by `openImage` of
`src/shared/api/opened-image.ts`, which the preview renderer shares).

The draft use cases form one application module, `DraftService` (`features/drafts/lib/draft-service.ts`),
which wires them to their collaborators. Its private implementation is `draft-attachment.ts` (the
attach pipeline: download, budget check, storage and placement), `draft-references.ts` (loading
stored references within the combined byte budget), `submission-references.ts` (`loadSubmissionReferences`: the
references as the provider is sent them; a stored JPEG without an EXIF segment, which every normalized upload is, is
sent as stored, and any other image is normalized in memory through `ImageNormalizer` and never written back, see
`model/exif-segment.ts`) and `draft-save.ts` (saving a draft); nothing outside the module imports them. The view every draft operation
returns, `draftView`, sits beside its schema in `model/draft-views.ts`. `DraftAccess` (`draft-access.ts`) is a sibling
service the composition root wires separately.

Named guard helpers live with their layer. Custom application-owned errors extend
`Schema.TaggedError`; attachment errors retain their diagnostic codes, stage, HTTP status
and retry guidance. Remix actions render typed failures in private HTML. In the browser,
a component module that cannot be loaded fails with `StudioModuleError`, and a failed call is a `CallFailure`
(a Studio failure or an `RpcClientError`), shown through `callFailureMessage`.

## Generation, deletion and recovery

Submission claims a request ID before calling BFL. Repeated requests reuse that job,
including after an uncertain outcome. Provider requests retain the saved resolution (2k by default) and automatic aspect ratio and
`grounding:false`. Status polling never enters the paid submission path.

The polling coordinator receives a status-check callback and repeats it on a `Schedule`
(`Effect.scheduleFrom`): checks are spaced by the check interval and continue only while the
generation can change and the next check can start before the deadline, so a wait returns as soon
as no further check fits. Each check's provider timeout is the remaining budget (integer, capped at
the per-request limit); a timer that wakes after the deadline starts no check.
Waits are awaited and bounded; they are not detached background work. Pending
responses stay compact, and completion returns the existing stored-result DTO.

Gallery listing reads user-scoped job pages directly, independent of the limited
draft listing. Deletion writes a minimal tombstone before removing result bytes,
purges prompt/provider metadata and reserves the paid request ID. The generation
record model owns the tombstone rule (`model/save-outcome.ts`): a deleted record is
never replaced by a live one, and listings hide tombstones and group members
(`isListedRecord`). The repository's `save` reports a `SaveOutcome`, `Written` or
`Deleted` with the tombstone, so use cases branch on it instead of reading the record
again; conditional ETag writes keep the rule under concurrent writers, and late
downloads are purged. A failed purge can be retried. Drafts, uploaded references and
existing follow-up drafts remain independent of the deleted result.

`StoredResult` (`features/generations/lib/stored-result.ts`) is the one module for a
generation's stored original and the files derived from it. `ready(ref)` checks access and
readiness and returns the ready result: the generation, the original's size and type, a
clamped ranged byte source (`bytes`) and the whole original for delivery; `lookup(ref)` checks
access the same way and returns the generation with its ready result as an `Option`, for
polling. Every operation checks access, so no caller reads a stored result it may not see.
`store(file)` writes a `DerivedFile` (`model/derived-file.ts`: an `Original` with the generation
record that points at it, a `Preview` variant or its `PreviewInfo` dimensions) and then confirms
the generation still exists: an original saves its record, a preview re-checks generation access.
A deletion found by that check purges the generation's stored files and fails as not found.
Every live record save — observed progress, the record behind a stored original, a group's
projected summary — goes through `saveLiveRecord` (`lib/live-records.ts`), which fails as not
found on the `Deleted` outcome. `resultDescriptor` (`lib/stored-result.ts`) describes a ready result for
polling and the result tool.
Observation, result descriptors, MCP chunks, downloads and previews all reach stored results
through it, so readiness, ranged reads and the delete race have one implementation. It lives in
the generations slice because the stored result is part of the generation lifecycle and the
layer order puts generations below results; the result slice keeps only its own chunk policy
(`features/results/model/result-chunk-offset.ts`).

Result access checks ownership before returning private streamed bytes or viewer
HTML.
Large files use private links or bounded chunk recovery. Follow-up drafts copy the selected version’s saved prompt, choices and layout,
retaining the original uploaded scene, identity and optional reference snapshots. The generated output
is never used as an input. Submission requires a saved complete revised prompt;
historical generated-base ancestry is resolved back to its original references.

## Browser build and response policy

Remix 3.3.0 components under the slices' `ui/` folders replace HTML templates and imperative
controllers. The shared route map names every URL. Page actions load saved data through the
per-user Effect layer, then stream component SSR through the `render()` middleware
(`context.render`), which adds the standards-mode DOCTYPE while retaining streaming.

Server rendering supplies the gallery page, connection status, result prompt and
group progress before hydration. Native actions connect and disconnect the provider
and redirect to a safe GET; deletions are RPC mutations. Cursor pagination uses normal URLs;
Remix navigation revalidates server-owned state. The group component follows `groupStatusQuery` and the
`groupProgressQuery` stream over RPC, never through a submission operation.

`clientEntry` marks interactive components. Separate minified ESM boot and component
entries share content-hashed runtime chunks. The boot module dynamically imports
the exact same-origin component URL requested by Remix, including its version,
and validates the requested export. Components have no bootstrap side effects.
All modules are served by the same Worker at versioned/content-hashed URLs; no Node filesystem compiler runs in
production. Every page links the one content-hashed stylesheet
(`<link rel="stylesheet" nonce>`, immutable cache) with the same `csp()` nonce as the boot script and generated
hydration resources. CSP authorizes only same-origin assets, connections, forms and nonce-bearing script/style
elements; `style-src-attr 'unsafe-inline'` remains for typed custom properties set through the `style` prop (the
result preview's `--image-aspect` and `--image-width`, per-image values that a CSS module cannot hold and typed CSS
`attr()` is not yet available in every browser to replace). Remix rewrites matching resource nonces on frame responses.
Component text serialization escapes prompts and hydration props; no component renders raw HTML.

`on` handlers and mixins own browser behavior and dialog focus. Component programs are Effects bound to the
component's signal, and remote state comes from the page's atom registry. Disposal on pagehide
interrupts component fibers and the RPC streams of the registry; BFcache restoration starts from a fresh
GET. Original downloads and optimized previews remain on their existing private
routes. The browser bundle never imports application services or storage adapters.

## Verification

`npx turbo run test` builds first, then runs model/service, HTTP/MCP, provider, storage,
browser-client, dependency-boundary and deployment-artifact checks. Tests use
isolated mocked providers and real image fixtures without buying generations.
The application harness runs the real `R2Generations` over `MemoryBucket`, so use case
tests exercise the production claim, tombstone and listing rules.
Generation and group rules (idempotent submission, bounded slices, projection refresh,
deletion races) are tested through that harness at the facade; the Worker suites keep
only routing, ownership and wire-contract cases.
`npm run lint` checks strict contracts, unused declarations and the code conventions.
The suites use first-party `@effect/vitest` and `TestClock` to verify
interruption, deadlines, transport cleanup and paid-submission persistence;
`tests/app/worker.artifact.test.ts` exercises the built Worker.
`npm run check` runs `turbo run fmt:check lint test`: it regenerates the CSS-module typings, verifies formatting, lint and types, builds and then runs every suite, replaying each task whose inputs did not change from Turborepo's cache. Never hand-edit the build output in `dist/`.

Optional named references live in the composition and generation input snapshots.
The reference collection (`features/drafts/model/reference-images.ts`) defines deterministic
provider ordering and a public referenceMap. Scene/identity remain first; additional images
use saved insertion order. It alone numbers images and defines the `ref_image_N` tag: prompt
validation, layout validation and prompt assembly take the collection and ask it which tags
cite a numbered image, which tag is the scene and each image's tag and number, so no caller
counts images or computes positions. The same module validates keys, purposes and capacity
(the aggregate byte budget is `requireReferenceBudget` in `reference-budget.ts`); layout validation accepts only numbered image sources. The draft
use case authorizes before downloading and validates the reference budget before
storage writes. Generation resolves all stored assets before its idempotency claim,
so missing or excessive inputs cannot reserve or submit a paid job. Provider image
encoding is sequential, using the same ordered collection as prompt assembly.

`PreviewService` owns private preview selection and variant caching, separately
from original download delivery; it reads originals and caches variants through
`StoredResult`. The outbound image-preview renderer adapts a
bounded range-readable source to the pure-JavaScript codec library through a block-cached reader
(`buffered-range-source.ts`). It inspects
orientation-aware dimensions, crops/resizes without enlargement and emits small
JPEG or alpha-preserving PNG variants. Policy/URL helpers are shared by HTTP
views and the browser gallery so the same allowlisted widths drive srcset. The preview route decodes its query
straight into a `PreviewRequest` (`PreviewRequestSchema` in `results/model/preview-spec.ts`: `view` defaults to
`detail`, `width` is decimal digits only, decoded to an integer by `SchemaTransformation.numberFromString`); a query that does not decode is a 400, and `previewSpec` applies
the view's default and supported widths. Page and file routes decode their `draftId`/`requestId` params through
`GenerationRefSchema` (`refFrom`).
Private R2 variants are scoped by user, draft and generation; all versions are
purged on deletion, including cache writes that finish after a deletion marker.
The HTTP adapter revalidates authorization before conditional preview responses.
Original files are never overwritten or re-encoded for downloads.

R2 adapters each own one repository/store concern. `UserStorage` alone accesses the raw bucket and user-key prefix; repositories use scoped blob/metadata/JSON operations and prefix removal instead of reaching through to a bucket. Prefix removal streams the listing with `Stream.paginate` (one page requested as the previous is consumed) and deletes each page of keys in one batched R2 `delete` call. `R2Generations` applies the domain's replacement and listing rules to stored records rather than defining them.

## Generation groups

`GenerationGroup` (`features/generations/model/generation-group.ts`) owns immutable group membership, its resolution and a complete frozen draft (its `input`), and `model/group-request.ts` the group size and member ID rules; how member statuses tally into group counts and an overall group status lives in `model/group-status.ts`. Groups are part of the one generations module, `GenerationService` (`features/generations/lib/generation-service.ts`): its interface submits, polls, waits for, lists and deletes generations by reference (`submit`, `poll`, `wait`, `delete`, `list`, `history`) and groups (`submitGroup`, `pollGroup`, `groupStatus`, `deleteGroup`, `groupProgress`), and the facade exposes each of these operations one to one, keeping the group operations' names (only the MCP tools keep the `compose_*_bulk` wire names, and group records the persisted `kind: bulk`). `groupProgress` is the group counterpart of `wait`: a `Stream.paginate` of group polls that polls once right away, then once per check interval (the same interval a group view advises as `retryAfterSeconds`), each poll resuming at the member cursor the previous one returned, and ends once the group no longer reports `continuePolling`; it never submits queued work and lives only as long as its reader. The module keeps the group projection itself: polling, waiting for or deleting a member re-projects its group, so no caller has to. Its private implementation is `generation-submission.ts`, `generation-wait.ts`, `generation-observation.ts`, `generation-deletion.ts`, `group-polling.ts`, `group-records.ts`, `group-submission.ts`, `generation-history.ts`, `generation-listing.ts` and `submission-preparation.ts`; nothing outside the module imports them. The pure rules they apply live in `model/`: `group-members.ts` (member slices and the poll cursor), `poll-wait.ts` (the polling wait) and `generation-guards.ts` (record guards). The saved BFL key is read through `requireSavedBflKey` of the connections slice (`features/connections/lib/saved-bfl-key.ts`). The same folder also holds three sibling services the composition root wires separately: `GenerationAccess` (`generation-access.ts`, single-generation access checks), `StoredResult` (`stored-result.ts`, also used by the results feature) and `FollowUpService` (`follow-up-service.ts`); one helper shared by the module and those siblings: `live-records.ts` (`saveLiveRecord`); and `measured-generator.ts`, the provider port wrapped so that every call is measured and logged. Each step takes only the collaborators it uses and yields the request's repositories itself. A group call submits or checks at most three members. Each member uses the same conditional claim, provider adapter, result storage and deletion protection as a single generation, and single and group submissions share one pre-claim check (`prepareSubmission`: complete input, stored references as they are sent, the 20 MiB combined budget on those sent bytes, BFL connection) before anything is claimed. Each paid submission then runs `maskedSubmission` (`scene-face-masking.ts`): when the layout's `person_1` replacement row records a `faceBbox`, the `SceneFaceMask` port (`model/scene-face-mask.ts`, implemented by `api/scene-face-blur.ts`) blurs that face in the normalized scene in memory under the codec permit: the box is padded by `FACE_PADDING_RATIO` (12.5% per side), blurred with three box passes at `BLUR_RADIUS_RATIO` (a quarter of the padded box's shorter side) and feathered over `FEATHER_WIDTH` (6 px) (`model/face-mask-region.ts`), and the scene is re-encoded as JPEG 95 with its ICC profile (`api/scene-pixels.ts`). The prompt then gains the blurred-face line after the preamble (`ReplacementLayout.toPrompt('blurred')`). The blur never blocks the paid submission: without a `faceBbox` the scene is sent as normalized, and a decode, encode or permit failure, or a crash of the mask (reported to the error reporters first), sends it unblurred and logs `scene_face_mask_failed`; the `Generations.maskedSubmission` span records `sceneFaceMask` as `applied`, `skipped` or `failed`, and the `scene_face_mask` log line carries the same `outcome`. Person and optional reference images are never blurred. The combined budget is checked once more on the bytes finally sent. A group request requires a user-supplied count from 1 to 50. Repeating its ID resumes only unclaimed slots; changing its count is rejected. Uncertain/failed children are never resubmitted automatically.

Group records use the existing user/draft `jobs/` namespace with `kind: bulk`. Members retain `batchId` and `batchIndex`; repository pages filter members and project the group as one library/history entry. The group caches only its latest progress projection for listings, avoiding a fan-out over every member of every group. Detail/status reads compute current member state. Sparse pages preserve cursors.

`compose_generate_bulk` submits bounded work and returns `submissionRemaining`. Only repeating that paid operation with the same IDs and count starts the remaining slots. `compose_bulk_status` reads saved state; `compose_poll_bulk` polls existing jobs using a rotating cursor and never starts queued items. The group page uses these read/poll operations for automatic progress updates, with optimized responsive previews and individual original downloads. Leaving the page disposes the app and its atom registry, interrupting the progress stream; browser back/forward restoration requests fresh saved state. No hidden server background process or automatic re-submission is implied.

Group deletion first tombstones the group, then deletes/tombstones every member, including unsubmitted slots. The retained group marker contains membership IDs for purge retries but no saved prompt or references. Individual member deletion preserves the group and updates its progress/cover. Conditional writes prevent late polling/preview work from resurrecting deleted data. Shared deletion-dialog markup/controller serves both library and group pages.

## Boundary validation and diagnostics

Uploads retain their original bytes. Bounded JPEG/PNG decoders validate metadata
and consume every pixel block before storage; a shared per-isolate permit bounds
concurrent decode and render work (reading an image's metadata takes no permit). Truncated, corrupt, animated or oversized images fail before
attachment. Header dimensions alone never establish decodability.

HTTP errors are exhaustively matched by tag: authentication 401, a cross-origin unsafe request 403,
ownership/resource lookup 404, conflict/state/connection 409, validation 400, upstream 502, unavailable
storage/previews 503 and credential configuration 500. The JSON body is made by `ErrorBodySchema`
(`app/http/error-responses.ts`: `{ error, requestId? }`, `requestId` only on the opaque 500), which has no
transformations, so its value is its JSON form and the Remix `onDeny`/`onFailure` callbacks can answer
synchronously. Native form error pages
preserve the same classification. MCP tool failures are error results built by `effect/ai`; unknown
tools and protocol violations are JSON-RPC errors.
Defects are reported through `ErrorReporter` and log a generated request ID, the
route and method annotations and the allowlisted error class. Raw messages, stacks
(`Cause.pretty`), URLs, payloads and credentials are excluded. The safe 500 includes
the correlation ID. Pure interruption (`Cause.hasInterruptsOnly`) is propagated rather
than reported as a defect.
