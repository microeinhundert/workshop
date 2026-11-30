---
name: effect
description: Playbook for writing, reviewing or refactoring Studio code that uses Effect 4.1.6 (effect, effect/http, effect/rpc, effect/reactivity, effect/ai, effect/crypto, effect/encoding, effect/sql, @effect/sql-d1, @effect/vitest) on Cloudflare Workers.
---

# Effect 4 playbook (Studio)

Installed version: `effect@4.1.6` (with `effect/sql`), `@effect/sql-d1@4.1.6`, `@effect/vitest@4.1.6`, `@effect/platform-node@4.1.6` and `@effect/sql-sqlite-node@4.1.6` (tooling and tests only). The playbook covers the Site and every workspace package that uses Effect; a path without a package prefix (`src/…`, `tests/…`, `scripts/…`, `tooling/…`, `CONVENTIONS.md`) is the Site's, under `apps/site/`, and `node_modules/` is the repository root's. Every API name in this skill is an export of `node_modules/effect` 4.1.6; anything not checked is marked _(unverified)_. A note "verified in <version>" names the version its behaviour was probed on.

Authority order when sources disagree:

1. `node_modules/effect/dist/*.d.ts` (exact signatures, JSDoc "Gotchas")
2. `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/**`
3. `effect.website/docs/v4/*` and `github.com/Effect-TS/effect/migration/*.md`
4. Anything written for Effect 3 (blog posts, older answers, training data): treat as wrong until verified.

Project rules that shape every snippet below: arrow functions with block bodies (generators passed to `Effect.gen`/`Effect.fn` excepted), ≤ 10 statements and ≤ 30 lines per function, no returned ternaries, JSDoc on every function and module constant, hexagonal layering (see `CONVENTIONS.md`). Snippets omit JSDoc for brevity; real code must have it.

## Mental model

- `Effect<A, E, R>` is a lazy description: success `A`, typed failure `E`, required services `R`. Nothing runs until a runtime executes it.
- Two failure kinds: expected failures (values in `E`, tagged classes) and defects (bugs, `Effect.die`, thrown exceptions). Only the first is part of the domain.
- Services are typed keys (`Context.Service`) whose implementations are built by `Layer`s; `R` lists what is still missing. Provide layers once at the composition root.
- `Schema` is a bidirectional codec: one declaration yields the TS type, the decoder for untrusted input and the encoder for output.
- Pure fallible logic uses `Result` (v4's `Either`); effects lift it with `Effect.fromResult` (the Site's `src/` lifts it with `domain(() => …)`).
- Resources live in a `Scope`; layers and `Effect.acquireRelease` close them in reverse order.

## How Studio uses Effect

- **Services**: classes extending `Context.Service`, where the id is the package name, the module path and the class name (`'@studio/site/features/generations/lib/generation-access/GenerationAccess'`; effect-tsgo's `deterministic-keys` drops the class name when the file is named after it, as in `'@studio/site/app/views/viewer'`). One definition pattern, enforced by `studio/consistent-service-definition`: a service its module implements passes its `make` and infers its shape from it (`Context.Service<Self>()(id, { make })`, which also exposes `Self.make`); a port, a request value or a pure service names its shape with an interface (`Context.Service<Self, Port>()(id)`). A static layer is `layerNoDeps` while it still requires other services and `layer` once it requires none (`static readonly layerNoDeps = Layer.effect(this, this.make)`). The operations of a service are `(typeof Self)['Service']`, never `ReturnType`/`Effect.Success` of its `make`. Ports live in `*/model/`, one per file named after it (`generation-repository.ts`), adapters in `*/api/`, use cases in `features/*/lib/`. A service value written as an object literal is wrapped in `Self.of({ … })`. Example: `src/features/generations/lib/generation-access.ts`.
- **Composition root**: `src/app/studio-layer.ts` stacks the use-case layers with `Layer.provideMerge` / `Layer.provide`; `src/app/application-layer.ts` provides the adapters (each adapter class carries its own static layer) and the domain event buses to the Studio facade privately with `Layer.provide`, and exposes only the credential crypto and the platform services (`src/app/platform-layer.ts`) with `Layer.provideMerge`. `src/app/worker.ts` builds the application layer once per isolate and gives each request only a `Context` with its configuration, `UserData` and `SchemaMigrations` (the user's repositories over the request's D1 and R2 bindings); see ARCHITECTURE.md "Effect runtime". Tests replace platform services or adapters by passing a layer to `applicationLayer`/`createApplication`, which is merged after the defaults at every level: `Context.mergeAll` lets the later service of a key win, and the memo map builds the shared layer once. `Layer` is contravariant in its output, so a `Layer.Layer<never>` parameter accepts any requirement-free layer.
- **Errors**: tagged error classes; a module that declares several is named `*-failures.ts`, and none is named `*-errors.ts` (`studio/failure-module-name`) (`#src/shared/model/studio-failures.ts`, `bfl-failures.ts`, `attachment-failures.ts`; their shared `FAILURE_FIELDS` in `failure-fields.ts`). They are `Schema.TaggedError` classes (schema-backed, serialisable over RPC), unions of them are `Schema.Union`s such as `StudioFailureSchema`. `FAILURE_FIELDS.cause` is server-only: it never encodes, because `Schema.Defect()` would send the name and message of a wrapped foreign error to the client (`excludeCause` only drops the nested `Error.cause`). Wrapper errors carry a typed `reason` union; reasons are read for diagnostics (`attachment-diagnostics.ts`), and `Effect.catchReason(s)` is the handler to use when one needs recovery.
- **Pure domain logic**: a function annotated `Result.Result<…>`, or returning a `Result` (a call of an `effect` `Result` function such as `Result.gen`, `Result.fail` or `Result.map(result, f)`, in its data-first form when the function is dual; a `Result` value such as `Result.void`; or a call of a `require*` function) is named `require*`. `studio/result-function-name` reports a `require*` name only on a function built with `Effect.fn`, `Effect.fnUntraced` or `Effect.fnUntracedEager`, or annotated with a type other than `Result`: a plain unannotated `require*` function is not checked, and an object member is exempt from the missing-`require*` report. Declarations, `const` functions, class methods and class fields are checked. They combine with `Result.gen` and are lifted with `domain(() => …)` from `#src/shared/lib/domain-effect.ts`.
- **Foreign promises**: `io(() => …)` wraps `Effect.tryPromise` and classifies rejections as Studio failures; an operation that can observe cancellation takes the `AbortSignal` `tryPromise` passes it (`opened-image.ts`). `Effect.promise` is only for a Promise that cannot reject; tests may wrap one that can, since its defect fails the test (`studio/no-effect-promise` is off for `tests/**`), but a rejection the test expects still goes through `tryPromise` into a typed failure, so a crash cannot pass for it.
- **HTTP**: `effect/http` (`HttpClientRequest.schemaBodyJson` and `HttpIncomingMessage.schemaBodyJson` in the BFL adapter, `HttpServerResponse.*`). One `HttpRouter.toWebHandler` in `src/app/worker.ts` serves every route (pages, forms, files, assets, RPC, MCP and the operator routes), sharing the application layer's memo map with the isolate's `ManagedRuntime`; a client abort interrupts the request's fiber as Workers fire `request.signal` under the `enable_request_signal` compatibility flag the Site sets; writes finish despite it, kept alive with `waitUntil` until the request scope closes (`references/community-patterns.md`, "Abort") (`HttpEffect.toWebHandlerWith`; every matched route handler is interruptible unless it is registered with `uninterruptible: true` (`HttpRouter.ts`); only the global middleware and the route-miss path run uninterruptibly). `runStudioProgram` and `runOperatorProgram` in `src/app/http/effect-boundary.ts` wrap a route's program: typed failures become error responses, defects the reported 500, with the method and route on its logs. A posted form is read with `Multipart` through `request.multipartStream` (`request-form.ts`). A foreign Promise or stream callback inside a request runs on the calling fiber's services (`Effect.runPromiseWith(services)`; `Stream.toReadableStreamWith(stream, services)` for a stream), never through a bare `Effect.runPromise`.
- **Crypto/encoding**: `Aead`, `SecureRandom`, `Digest` (`effect/crypto`; the operator endpoints compare SHA-256 digests of migration tokens with `Mac.timingSafeEqual`, since it returns early on unequal lengths; group requests derive their member request IDs from a SHA-256 digest, `group-submission.ts`), `Hex` (`effect/encoding`), `Schema.Uint8ArrayFromBase64` for base64 bytes.
- **Configuration**: `Config` against a per-request `ConfigProvider.fromUnknown(env)` in the request context (`#src/shared/lib/credential-encryption-key.ts`, `src/app/worker.ts`); secrets as `Schema.Redacted`, and `Config.Redacted` for a variable named for a key, secret, token or password (`studio/redacted-secret-config`).
- **Observability**: JSON `Logger` layer, `Effect.annotateLogs` on routes and pages (a log's message is a snake_case event-name literal, or a module constant of one, with no further arguments and no `log` option on `Effect.ignore` or `Effect.ignoreCause`, which would log the whole cause (`ignoreLogged` of `#src/shared/lib/logged-failures.ts` logs the event with the failure's tag, then drops it; `ignoreCauseLogged` replaces the `Effect.ignoreCause` option, logging whether the cause held a typed failure's tag, a defect or only an interrupt, and reporting a cause with a defect to `ErrorReporter`; the running fiber's own interruption is neither logged nor dropped; outside the Site, which has no such helper, `Effect.tapError` with an annotated `Effect.log*` event then `Effect.ignore`, as `removeStaged` in `packages/plugin-cli/src/features/plugin/lib/plugin-staging.ts` does), `studio/log-event-name`, and no annotation key names content such as a message, URL, payload or secret, `studio/no-sensitive-log-annotations`), `ErrorReporter` for defects (`src/app/http/defect-reporting.ts`), `Metric` counters/timers for tools and provider calls, each finished call also logged as `studio_tool_call` / `studio_provider_call` with outcome and `durationMs` (`#src/shared/lib/call-metrics.ts`; the provider ports are wrapped by `measuredGenerator` and `measuredKeyVerifier` in their slices' `lib/`).
- **Domain events**: one `EventBus` port per slice (`ConnectionEvents`, `GenerationEvents`, each with its own `Schema.TaggedUnion` in the slice's `model/`; the contract is `#src/shared/model/domain-events.ts`) on an unbounded `PubSub`; subscribers take a scoped `PubSub.subscribe` (the application has none; the domain event test reads its subscription with `PubSub.takeAll`, and a streaming subscriber would use `Stream.fromSubscription`). The application's buses log each event when it is published, in the publishing request (`loggedDomainEvents` in `#src/shared/lib/domain-event-bus.ts`); no subscriber fiber runs with the runtime.
- **Tests**: `@effect/vitest` (`it.effect`, `layer`) and its `assert` (`import { assert, it } from '@effect/vitest'`, as most tests do), with `@effect/vitest/utils` only for its helpers that `assert` lacks (`assertSome`, `assertNone`, `assertSuccess`, `assertFailure`, ...), `TestClock` from `effect/testing`.
- **Node.js entry points** (tooling only; `@studio/browser-tests`, `@studio/harness-kit`, `@studio/plugin-cli`, `@studio/sites-checkout`, and the Site's `scripts/studio-db.ts`, which keeps its subcommands in that one file and its operator requests in `scripts/database/`): one `src/app/cli.ts` per package runs an `effect/cli` `Command` tree with `Command.run(command, { version }).pipe(Effect.provide(layer), NodeRuntime.runMain())` (`NodeServices.layer`, or the package's application layer over it in `apps/browser-tests/src/app/cli.ts`); subcommands live in `src/app/cli/`. A flag that may repeat (`--flow grid --flow favorites`) is `Flag.atLeast(0)` on the single flag, which parses to `readonly A[]`, empty when the flag is absent (`flow` in `apps/browser-tests/src/app/cli/e2e-command.ts`). A failure a person or agent should read exposes `[CliError.userMessage]`, so `Command.run` prints it once with the CLI formatter and fails with the same tag (`HookRefused` in `packages/harness-kit/src/shared/model/hook-failures.ts`, `ToolFailed` in `apps/browser-tests/src/shared/model/tool-failed.ts`, `OperatorRequestFailed` in `scripts/database/operator-request-failed.ts`, `PreparationFailed` in `packages/sites-checkout/src/shared/model/preparation-failed.ts`); nothing prints a failure by hand or sets `Runtime.errorReported` itself. An entry point whose exit code is a protocol passes its own `Runtime.Teardown` (`failClosedTeardown`: 0 on success, 2 otherwise, because `defaultTeardown` exits 0 for a bare `ShowHelp`); `runMain` reports a failure that `Command.run` did not print, and every defect, with `Effect.logError` on the default logger, which writes to standard output; an entry point whose caller reads only standard error, as Claude Code does for a hook that blocks, passes `disableErrorReporting: true` and reports them on standard error itself (`withFailureReport` in `packages/harness-kit/src/shared/lib/failure-report.ts`: `Effect.tapCause` writes the unreported cause with `Console.error(Cause.pretty(cause))` and `References.LogToStderr` keeps the logs off standard output); a hook that guards nothing shares that teardown and recovers its own failures, down to defects with `Effect.catchDefect`, so it ends with 0 (`sessionStartRule` in `packages/harness-kit/src/features/session/lib/session-start-check.ts`). `@studio/harness-kit` tests its command tree with `Command.runWith(command, { version })(args)` (`packages/harness-kit/tests/helpers/harness-kit-run.ts`); a test gives a case its own standard I/O with `Effect.provideService(Stdio.Stdio, Stdio.make({ … }))`, since `strict-effect-provide` rejects `Effect.provide(Stdio.layerTest(…))` anywhere in tests, helpers included.
- **Browser components**: a component never runs an Effect itself. Its browser programs are Effect UI values the host runs in the app fiber: a `Command` (`Command.make`, or a `Command.Service` for one that reaches a service) issued from `update` with `$.run` and answered with a message, a `Subscription` (`Router.subscription`, `Subscription.make`) that sends messages while the Model needs it, and a mount (`Mount.make`) that runs on an element after the commit, as `Motion.EnterPage` of `packages/ui/src/shared/ui/motion/motion.ts` does, so a browser-only program never holds the commit back. The host interrupts every one of them with the root, since they all run in the app fiber that `app/ui/hydrate-entry.ts` forks.
- **Effect UI components** (see also the [`effect-ui`](../effect-ui/SKILL.md) playbook; `apps/site/ARCHITECTURE.md`, "Effect UI pages"):
  - **Commands:** A command that reaches a service (the Studio RPC client, any I/O), or that declares `invalidates`, `optimistic` or `writes`, is a `Command.Service`, since a `Command.make` body may require framework services only and declares none of them; `Command.make` is for a body that needs nothing else (`WaitBeforeRetry` in `packages/ui/src/shared/ui/preview-image/preview-image.ts`). A command one component issues returns that component's own message, settling the call with `settleCall` (`#src/shared/model/call-failure.ts`), which maps a failure to the component's failure message with the text a page shows for it (`callFailureMessage`) and a success to its success message, as every command of `apps/site/src` does (`SetFavorite` in `apps/site/src/features/results/ui/favorite-toggle/favorite-toggle.ts`), or, when it has nothing to report, is a silent Service with no `success` (`RefetchResultInfo` in `apps/site/src/features/results/ui/result-details/result-details.ts`, whose `invalidates` does the work); When two components issue the same write, the documented route (`node_modules/@effect/ui/AGENTS.md`, "Organizing an app") shares the service method and gives each issuer its own command in its own file, answering with its own messages: `apps/site/src/features/results/client/favorite-choice.ts` holds the favorite save (`saveFavoriteChoice`, `FAVORITE_SAVE`, `readPressTime`), from which the favorite toggle and the library viewer's images each declare their `SetFavorite` and `ReadPressTime`. The issuer's own command is the only form in use: no `Command.match` or `Command.map` is left in `apps/site/src`, and `Command.asNoop` remains only on the Router commands: `Router.push` in `apps/site/src/app/ui/studio-app/studio-app.ts` and `Router.patchSearch` in `namedImage` (`apps/site/src/shared/model/routes/studio-route.ts`); `Command.match` would be the route for a command several components issue or a library command.
  - **Routing and props:** The root's `Router.prefetch` (`studioPrefetch` in `apps/site/src/app/ui/studio-prefetch.ts`) runs in the root's context, so the root provides the pages' query layers (`STUDIO_PAGE_QUERIES`) at the declarer and the pages reuse what it built (`Component.provide` in `Component.ts` of `@effect/ui`). A server render ships the root's props (`includeProps`) only with a rejection, the one prop the URL cannot give back; otherwise the browser reads them with the `Router.props` fallback (`apps/site/src/app/ui/studio-hydration-props.ts`). A choice shown before the Worker answers is an `optimistic` patch, dropped when the run fails; an answer that is the new state is a `writes` entry, so its query is not fetched again (`ConnectionStatus.set` in `ConnectKey` and `Disconnect` of `connection-page.ts`).
  - **Tests:** Tests build `TestHost.layer()` beneath the app layers with `Layer.provideMerge`, so the tree and the layers share its host. A page or component test waits through its `HtmlPlay` steps and `play.expect`, which retry until the view matches; a command harness that drives a tree without a view waits for in-flight Command runs, fetches and loads with `settledRuns` (`apps/site/tests/helpers/settled-runs.ts`, used by `tests/pages/groups/group-page/group-page.play.test.ts` and `tests/features/results/ui/library-viewer/library-viewer.play.test.ts`), which fails when they do not settle. An `update` branch that is awkward to reach through the view, such as a submission while a run is pending, is a `Story` test, and a mount's arguments are asserted with `HtmlScene`'s `expectMount`, since mounts do not run in `TestHost`. Each kind of test has its own file beside the module's plain `.test.ts`, which keeps the SSR views and axe checks: `HtmlPlay` tests in `<module>.play.test.ts`, `HtmlScene` tests (and those of a scene helper built on it, listed in the rule's `sceneHelpers` option in `apps/site/tooling/lint/oxlint.ts`) in `<module>.scene.test.ts` and `Story` tests in `<module>.story.test.ts`, with the fixtures they share in `tests/helpers/<module>-fixtures.ts` (`studio/effect-ui-test-file-kind`).
  - **Hydration:** The browser hydrates with `HtmlHydrate.hydrateEffect` in a scoped program (`app/ui/studio-hydrate.ts`). `app/ui/hydrate-entry.ts` waits for the first paint with `afterFirstPaint` (`app/ui/first-paint.ts`) and then imports that program dynamically and runs it, so compiling the app does not hold the first paint back. `afterFirstPaint` waits for the next animation frame through `Effect.callback`, timed out after 100 ms with `Effect.timeoutOption` for a hidden tab that gets no frames, and then for a timer task with `Effect.sleep` of 1 ms, which runs after the frame callback, so the frame's rendering finishes first; a sleep of 0 would also post a timer task in a browser, and 1 ms keeps the wait visible under `TestClock`. Effect UI's `AnimationFrames` reference cannot serve here: it comes with `BrowserHost.layer` in the app's chunk, which the entry must not load before the paint. `watchPageLifecycle` (`app/ui/page-lifecycle.ts`) ties the app fiber to the page: a `pagehide` interrupts the fiber, which releases the hydrated root, and a `pageshow` of a page the back-forward cache restored reloads it.
  - **House rules:** The component rules of `@effect/ui`'s `AGENTS.md` that the syntax tree shows are house rules: one component per module (`studio/one-component-per-file`), each Command in its issuer's module or a feature's `client/` directory (`command-in-issuer-file`), each Site command's call settled with `settleCall` rather than a hand-written `Effect.match` or any of its variants (`matchEager`, `matchEffect`, `matchCause`, `matchCauseEager`, `matchCauseEffect`, `matchCauseEffectEager`) (`require-settle-call`, enabled in `apps/site/tooling/lint/oxlint.ts` only, since `settleCall` lives in the Site), no `Effect.run*` in a module with a component (`no-effect-run-in-components`), no `HtmlScene.start`, `Scene.start` or `Story.start` in tests (`no-scene-start`), the DOM read only in the UI kit's primitives and lib and the Site's boot modules (`no-dom-outside-primitives`), no `…Skeleton` components (`no-skeleton-components`), message tags as past-tense facts (`past-tense-messages`), a parent's message for a child's event named for the event and then the child, the same child name across one `onEmit` map and `RequestedClose<Child>` for an `onClose` (`child-named-messages`), a Command's or mount's name ending in its binding (`ui-definition-name`), view functions in CapitalCase (`view-function-case`) taking `(h)` or `(h, options)` as the kit's do, as does every helper that takes `h` first (`view-function-options`), a stateful component's directory kept to its file kinds, with its schemas in `-messages` (`component-file-kind`), each Schema's type alias named after the Schema (`type LibraryViewerModel = typeof LibraryViewerModel.Type`, `ui-schema-type-name`), the pages in `src/pages/`, named `…Page` and imported only by the app shell and the tests (`page-placement`, while `apps/site/tests/tooling/architecture.page-folders.test.ts` checks that each page's folder is its URL), no `Changed…` message sent right after a Story's `loaded` step, which sends it when the query has an `onChange` (`no-changed-after-loaded`), and `TestHost.layer()` beneath the app layers (`test-host-beneath-app-layers`); `tests/tooling/test-layout.test.ts` gives every component a mirrored test.
- **Effect UI address state**: a page that uses its search writes it itself, as Effect UI documents (`node_modules/@effect/ui/src/Router.ts`, the module notes on `Router.patchSearch`; `ai-docs/src/10_ui/35_url-state.ts`): the root passes the page its whole route as props, typed by a subset of the route union (`LibraryPageRoute = StudioRoute.subset(['Home', 'Library'])` in `apps/site/src/pages/library/library-page/library-page-messages.ts`, `GroupPageRoute` beside the group page), and the page runs `Router.patchSearch(StudioRoute, route, patch).pipe(Command.asNoop)` on its own route (`namedImage` in `apps/site/src/shared/model/routes/studio-route.ts`, which replaces the history entry); the new route comes back through the root as props. The root relays no search patch, and a page's `Requested…` events are left for what only the root does, such as leaving the page (`RequestedGroups`). Its tests assert the patch with `.resolve(patchedImage(route, image), 'navigated')` in a `Story` or `HtmlScene` (`apps/site/tests/helpers/patched-image.ts`) and read the written URL in an `HtmlPlay` from the history its Router runs on (`AddressHistory` of `studioAppRecording` in `apps/site/tests/helpers/studio-app-at.ts`, its `entries()`). The history is built in each build of the layer, never when the layer value is made: pass `url` to `Router.memory`, or call `Router.memoryHistory` inside `Layer.unwrap(Effect.sync(…))` or `Layer.suspend`, since a history made at module scope or passed into a returned layer is shared by every build, one per test under `buildPerTest` (`studio/no-shared-memory-history`). A page may import `StudioRoute` (`apps/site/src/shared/model/routes/studio-route.ts`) to print a link; a feature, below that layer, cannot (`site/hexagonal-architecture`). A correction that follows from fetched data, such as naming the neighbour of an image that left the listing, comes from a `Subscription.make(name, deps, build)` keyed on the value named and its replacement, never from a query's `onChange`: the server render drops a Command issued from `update` (`Command.ServerCommandIssued`, which fails `ssr`), while a Subscription other than a query watch never runs on the server.
- **Browser boundaries**: only the page's two boot modules run effects detached, exempt from `studio/no-detached-effect-run` (`SITE_EXEMPTIONS` in `apps/site/tooling/lint/oxlint.ts`): `app/ui/hydrate-entry.ts`, which forks the app fiber with `Effect.runFork`, and `app/ui/page-lifecycle.ts`, whose `watchPageLifecycle` interrupts that fiber on `pagehide`. In `src/`, where `studio/no-effect-promise` bans `Effect.promise`, a promise whose rejection is meant as a defect takes `Effect.tryPromise({ try, catch: Cause.die }).pipe(Effect.catch(Effect.failCause))`, which gives the same `Die` cause as `Effect.promise` (`disposing` in `app/worker.ts`); `catch: Cause.die` alone fails with the `Cause` itself, and tests write plain `Effect.promise`. That idiom fits only such a rejection; one the page expects and recovers from is a typed failure. A chunk's dynamic import is one: it rejects when the connection drops or a deploy retired the hashed chunk the page names, so `loadHydrationChunk` (`app/ui/hydration-chunk.ts`) fails with `HydrationChunkUnavailable` (which spreads `FAILURE_FIELDS`, since `studio/no-encoded-failure-cause` bans a `Schema.Defect` cause and a string `cause` in `X.make({…})` or `new X({…})`) and reloads the page once, marking the reload in `sessionStorage` so a chunk that keeps failing does not reload in a loop. `node_modules/@effect/ui/AGENTS.md`, "Code splitting", advises a `vite:preloadError` listener that reloads; reloading on the rejected import is equivalent, because Vite's preload helper rethrows the error after it dispatches that event (`handlePreloadError` in `node_modules/vite/dist/vite/node/chunks/node.js`). The storage is read through a lazy accessor inside the `Effect.try`, since a browser that blocks site data throws from the `sessionStorage` getter itself, and a mark that cannot be read or written is logged as a warning; the entry still logs the failure through `reportFailure`.
- **Strict indexing**: `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on. Read indexes with `Array.head`/`Array.get`/`Record.get`, and the first or last element of a `NonEmptyArray` (such as a `String.split` result) with `Array.headNonEmpty`/`Array.lastNonEmpty`, never by destructuring (`studio/no-array-destructuring` reports a property read, an `?? []` fallback or a defaulted element; `studio/prefer-non-empty-element` reports `head`/`last` on a split); lift the `Option`s with `Effect.fromOption` in generators; `Option.all([a, b])` turns two optional reads into one optional tuple. `Record.get` and `Record.has` infer the key type from the record, so an exact-key table (`as const`, `satisfies`) rejects a `string` key and a dictionary annotation loses its keys: a static table read by a key that is not a literal is a `LookupTable` of `@studio/effect-kit` (`packages/effect-kit/README.md`), `LookupTable.make({ … })` once (`LookupTable.make<Key, Value>({ … })` for a table that must cover a union, `LookupTable.make<Entries>({ … })` when the value type differs by key, never `satisfies` or `as` on the entries) and `LookupTable.lookup(table, key)` for any string, `LookupTable.get(table, key)` for a key of the table, `LookupTable.isKey(table)` to narrow one (`studio/prefer-lookup-table`; `studio/no-known-value-widening` reports explicit type arguments that widen a table at a `Record` call, and a `Schema.Literals` argument that is a call or a name; `studio/prefer-lookup-table` also requires the entries of `LookupTable.make` inline, without `satisfies` or `as`).
- **Inline code snippets**: a multi-line template literal (a config file, a script, JSON, a module a test or the code writes) is indented with the code around it and tagged with `unindent` of `@studio/effect-kit` (`packages/effect-kit/README.md`), which drops the empty first line, the blank last line and the shared indentation, and keeps interpolated values as they are; the snippet itself follows the repository's formatter settings (TypeScript, JSON) or the shell style of the other scripts. `studio/require-unindent` reports a template literal that continues at column 0; `@studio/oxlint-config`, which `@studio/effect-kit` lints with, indents its snippets without the tag.
- **Unsafe APIs**: `Layer.makeMemoMapUnsafe` (the memo map shared by the runtime and the Effect HTTP handlers) is the one `*Unsafe` constructor that allocates state, once per application in `createApplication`, because the memo map must exist before any runtime does. State that every request of an isolate shares is a layer service built inside its layer instead, which that memo map builds once for the runtime and the router: the codec permit's line of requests is a `Ref.make` in `Layer.effect` (`CodecPermit` of `apps/site/src/shared/api/image-codec-permit.ts`, provided in `applicationLayer`), and a test gets a fresh line from `CodecPermit.make`. `DateTime.makeUnsafe` (which throws on an invalid input instead of failing in the error channel; each use passes a value known to be valid) is used in `generation-wait.ts`, in the stand-ins `group-folders-stand-in.ts`, `library-images-stand-in.ts` and `group-page-stand-in.ts`, and in test fixtures, besides the narrower allowances of named test files and helpers (`Ref.getUnsafe`, `Deferred.doneUnsafe` and `SecureRandom.randomBytesUnsafe`); `HttpServerResponse.jsonUnsafe` (which throws on a value that cannot be serialised; it is given a value that always can) is used only in `error-responses.ts`; `Queue.offerUnsafe` is used only in `event-streams.ts` of `packages/ui`. A method read from a value is reported too, named with a leading dot in the rule's `allow` option (`fiber.pollUnsafe()` is `.pollUnsafe`, `time.nowUnsafe` is `.nowUnsafe`); the Site allows `.currentTimeMillisUnsafe`, `.currentTimeNanosUnsafe` and `.monotonicTimeNanosUnsafe` in `src/app/dev-clock.ts`, which implements the `Clock` interface's synchronous readings from the underlying clock's, and `.nowUnsafe` in `tests/helpers/controlled-clock.ts`, which answers them from the time the test owns; `packages/ui` allows `.interruptUnsafe` in `tests/shared/ui/motion/motion.cut-short.test.ts`. Randomness always comes from the `SecureRandom` service, including the id of a reported defect (`src/app/http/defect-reporting.ts`), so `RequestServices` and the MCP caller's context carry it.
- **Option in generators**: `yield* option` does not type-check inside `Effect.gen` here; lift it with `yield* Effect.fromOption(option)` (fails with `NoSuchElementError`).

## Decision rules

- **Reusable effectful function**
  - Use: `Effect.fn('Service.op')(function* …)`, or `Effect.fnUntraced` in hot paths and small helpers
  - Not: `(x) => Effect.gen(…)` wrappers (`studio/no-effect-gen-wrapper`)
- **Inline effect**
  - Use: `Effect.gen(function* …)`
  - Not: `pipe(Effect.flatMap…)` chains
- **Service definition**
  - Use: `Context.Service<Self>()(id, { make })` or `Context.Service<Self, Port>()(id)` + `static layer`
  - Not: `Context.Tag`, `Effect.Tag`, `Effect.Service`
- **Service with default value**
  - Use: `Context.Reference<T>(id, { defaultValue })`
  - Not: `FiberRef`
- **Typed error**
  - Use: `Schema.TaggedError<Self>()('Tag', fields)`
  - Not: `new Error`, `throw`, string failures
- **Error that wraps sub-causes**
  - Use: `reason: Schema.Union([...])` + `Effect.catchReason(s)`
  - Not: a new error class per call site
- **Catch all typed errors**
  - Use: `Effect.catch`
  - Not: `Effect.catchAll` (v3)
- **Catch by tag**
  - Use: `Effect.catchTag('A', f)` / `catchTag(['A','B'], f)` / `catchTags({…})`
  - Not: `if (e._tag === …)` in `Effect.catch`
- **Error to value**
  - Use: `Effect.result` (gives `Result`), `Effect.exit`
  - Not: `Effect.either` (v3)
- **Pure fallible logic**
  - Use: `Result.gen`, `Result.succeed`/`fail`
  - Not: `Either`, exceptions
- **Untrusted input**
  - Use: `Schema.decodeUnknownEffect(S)` (or `…Result` in pure code); `Schema.decodeEffect(S)` when the input is already typed as `S.Encoded` (a `string` for `Schema.fromJsonString`)
  - Not: `JSON.parse`, `typeof`, casts
- **JSON text**
  - Use: `Schema.fromJsonString(S)`
  - Not: `JSON.parse` / `JSON.stringify`
- **Absence**
  - Use: `Option`, `Effect.fromNullishOr`, `Result.fromNullishOr`
  - Not: `null` checks (the nullable layout row fields are the documented exception, CONVENTIONS "Type safety")
- **Branching on a union or literal**
  - Use: `_tag`: `Match.valueTags` / `Match.tag(…)` + `Match.exhaustive` or `Union.match`; another discriminator (`kind`, `type`): `Match.discriminatorsExhaustive(field)({ … })`; a literal union: `Match.when(…)`/`Match.whenOr(…)` + `Match.exhaustive`. `Match.orElse` only for open input, an optional value or a fallback that takes the narrowed rest (`studio/prefer-effect-match` reports literal ternaries and `if`s, and `Match.value` of a boolean that ends in `Match.orElse`: a boolean has two cases, which an `if` with an early return says)
  - Not: non-exhaustive `if` chains, literal ternaries
- **Time**
  - Use: `DateTime.now`, `Clock`, `Duration` constructors (`Duration.seconds(2)`; a span constant holds a `Duration`, converted with `Duration.toSeconds`/`toMillis` only at the wire), `Effect.sleep`
  - Not: `Date.now()`, `setTimeout`, duration strings (`studio/no-duration-string`), numbers named for a unit
- **Retry/repeat/poll**
  - Use: `Effect.retry(Schedule…)`, `Effect.repeat`, `Stream.fromEffectSchedule`
  - Not: loops with sleeps
- **Batching lookups**
  - Use: `Request.Class` + `RequestResolver.make` + `Effect.request`
  - Not: hand-rolled DataLoader
- **Per-key resources (user, tenant)**
  - Use: `LayerMap.Service`
  - Not: `Map<string, Runtime>`
- **Calling Effect from foreign code**
  - Use: `ManagedRuntime.make(layer)` or `HttpRouter.toWebHandler` at module scope
  - Not: `Effect.runPromise(effect.pipe(Effect.provide(...)))` per call when a layer is reused
- **Follow state across polls**
  - Use: `Stream.paginate(first, poll)` returning `[[value], Option<next>]`; `Effect.sleep` inside `poll` paces it
  - Not: `Stream.repeat` with mutable cursors
- **Request-scoped context on a stream**
  - Use: `Stream.unwrap(Effect.map(open, (ctx) => Stream.provideContext(stream, ctx)))`
  - Not: providing context per element
- **Fan-out events**
  - Use: `PubSub` + `Stream.fromSubscription`
  - Not: ad-hoc listener arrays
- **Secrets**
  - Use: `Config.Redacted` / `Redacted.make`, read with `Redacted.value` at the edge
  - Not: plain strings in logs
- **Random/crypto**
  - Use: `SecureRandom`, `Aead`, `Digest`, `Mac` (`effect/crypto`)
  - Not: `crypto.randomUUID`, `crypto.subtle`
- **Browser↔server data**
  - Use: `effect/rpc` (`RpcGroup`, `RpcClient`) answering Effect UI's `Query.Service` reads and `Command.Service` writes (`StudioRpcClient` in `studio-rpc-client.ts`)
  - Not: `fetch` + hand-built JSON
- **Invalidating queries**
  - Use: one `Query.Tag` per kind of change (`GENERATIONS_TAG`, `FAVORITES_TAG` in `query-tags.ts`); a query lists every tag it shows (`SAVED_GENERATION_TAGS`), a command invalidates only its own (`invalidatesGenerations` in `generation-commands.ts`, `FAVORITE_SAVE` in `favorite-choice.ts`), or the whole query when exactly one query shows the change (`ConnectKey` and `Disconnect` in `connection-page.ts` invalidate `ConnectionStatus`)
  - Not: one tag for everything, which refetches unrelated queries
- **Type guards**
  - Use: `Predicate.*`, `Schema.is(S)`
  - Not: hand-written `isRecord`

## Idioms and anti-patterns

Service, layer and traced operations:

```ts
const make = Effect.gen(function* () {
  const draftAccess = yield* DraftAccess;

  const generation = Effect.fn('GenerationAccess.generation')(function* (ref: GenerationRef, message?: string) {
    yield* draftAccess.composition(ref.draftId);
    const generations = yield* Generations;
    const found = yield* generations.get(ref);

    return yield* domain(() => {
      return requireVisibleSingleGeneration(found, message);
    });
  });

  return { generation };
});

export class GenerationAccess extends Context.Service<GenerationAccess>()('@studio/site/features/generations/lib/generation-access/GenerationAccess', { make }) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
```

Errors: always `return yield*` a failure so control flow ends.

```ts
const readDraft = Effect.fn('Drafts.read')(function* (draftId: DraftId) {
  const found = yield* drafts.find(draftId);

  // correct
  if (Option.isNone(found)) {
    return yield* new DraftNotFound({ draftId });
  }
  // incorrect: execution continues, type narrowing lost
  //   yield* Effect.fail(new DraftNotFound({ draftId }));
  // incorrect: escapes the error channel as a defect
  //   throw new Error('Draft not found');

  return found.value;
});
```

`Effect.fn` takes combinators as extra arguments after the body, which apply to each call's effect inside its span; the function it returns has no `.pipe`, so piping it is a type error that throws at runtime (`studio/no-effect-fn-pipe`):

```ts
const send = Effect.fn('Mailer.send')(function* (to: string) { … }, Effect.mapError(toMailerError));
```

Decode at the boundary, never cast:

```ts
// correct: typed SchemaError in the error channel (src/features/generations/api/bfl-responses.ts)
const acceptedBody = HttpIncomingMessage.schemaBodyJson(BflAcceptedSubmissionSchema);
// incorrect: unchecked cast
const body = (await request.json()) as { key: string };
```

Outbound wire shapes: return domain values from use cases and encode them at the boundary through a schema
(`Schema.encodeEffect(S)`, or `Schema.fromJsonString(S)` for JSON text, or `HttpServerResponse.schemaJson(S)` built at module scope for an HTTP response). Verified in 4.1.6:

- Struct encoding drops keys the schema does not declare and emits keys in field order, so one presented value
  can be encoded through a full schema and a narrower one (`S.mapFields(Struct.omit([...]))`) for a summary.
  Overriding a spread field keeps its original position, which keeps hydrated prop order stable.
- `Schema.Uint8ArrayFromBase64` encodes bytes as base64 (`data` of a result chunk or read draft image).
- Domain fields and every wire or storage shape Studio owns share one camelCase name (CONVENTIONS, naming), so own
  boundaries map no keys. `Schema.encodeKeys` renames keys only at a foreign seam: in the BFL adapter (`id →
  bflId`, `polling_url → pollingUrl`) and in `FluxPromptLayoutSchema` (`features/drafts/model/flux-prompt-layout.ts`),
  which writes FLUX's own `src_bbox`/`tgt_bbox` layout line into a prompt. `encodeKeys` also wraps a `Schema.Class` (it only needs `.fields`); its output
  has no `.fields` (read `.to.fields`), so all renames of one schema go in one mapping, applied last.
- `Schema.Struct({ ...GenerationRefSchema.fields, … })` makes every view of a generation a structural `GenerationRef`.
- A view narrows a nested domain value by its field schema (`input: Schema.optionalKey(Schema.Struct(Struct.pick(
  GenerationInputSchema.fields, ['prompt'])))`), so the card is `Struct.pick(record, [...])` and keeps the record's
  layout; nothing is copied out of `input`.
- Absent stays absent: MCP and RPC encode with `Schema.toCodecJson`, which writes a `Schema.optional` key holding
  `undefined` as `null`; own schemas use `Schema.optionalKey`, whose Type admits no `undefined`. Never set an optional key to `undefined` (`Struct.pick` copies only present keys); a value
  that can be cleared is an `Option` stored as `Schema.OptionFromOptionalKey(X).pipe(Schema.withConstructorDefault(
  Effect.succeedNone))`, which omits the key for `None` and lets `make` leave it out.
- Spreading a `Schema.Class` instance is rejected by `typescript/no-misused-spread`; take its fields with
  `Struct.pick(instance, Struct.keys(Class.fields))`.
- `effect/ai` `McpSchema` (`CallToolResult`, `TextContent`, `ImageContent`, `ResourceLink`) builds MCP tool
  results with `.make(...)`; `McpServer` uses a tool's `success` schema as `structuredContent`. Plain JSON
  tools go through `Toolkit` + `McpServer.toolkit`; a result with images or resource links needs
  the `addTool` method of the `McpServer.McpServer` service (see `references/official-platform.md` for the 4.1.4 MCP wire details).

Inbound wire shapes decode straight into the domain shape the use case takes; no mapping function sits between them.
Verified in 4.1.4:

- An input names its fields as the domain does and is a schema of its feature's `model/`, so a tool that addresses a
  generation and adds fields takes a model schema built with `addressedInput({ … })` (`compose_edit`:
  `EditRequestSchema = addressedInput({ instruction: Schema.String })` in
  `features/generations/model/generation-views.ts`), and its use case takes the decoded value as its one parameter
  (`FollowUps.edit(request: typeof EditRequestSchema.Type)`). Tool parameters and RPC
  payloads accept any `Schema.Constraint`, so they take a transformed schema directly, and the published JSON schema
  is its encoded side (keys keep the field order).
- A domain value that inputs extend is a `Schema.Struct`, not a `Schema.Class`: a `Struct` Type is structural, so
  `Ref.mapFields(Struct.assign({ offset }))` decodes into a value that _is_ a `GenerationRef` carrying the extra field,
  and JSON-hydrated page props are valid values. A `Class` would need an instance and fail on plain objects.
- An optional input with a default decodes the default: `X.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0)))`;
  the encoded (published) side stays optional, the use case takes a plain `number`. The default is an `Encoded`
  value: for a schema whose Type and Encoded differ, encode the domain default once at module scope
  (`UNPROJECTED = Schema.encodeEffect(GroupProjectionSchema)(projectMembers([]))` in `listed-generations.ts`).
  `withDecodingDefaultTypeKey` takes a Type default but applies `toType` to the field, dropping its decoding
  transformation, so it fits only schemas whose Type and Encoded agree.
- A partial update is `Schema.Struct(Struct.pick(FIELDS, [...])).mapFields(Struct.map(Schema.optionalKey))`.
- `Schema.Literals` and `Schema.Union` take an inline tuple (or one kept by `as const` or `Tuple.make`): a widened array is "unsupported despite being accepted by the signature" (`node_modules/effect/src/Schema.ts`, the gotchas of `Union` and `Literals`). A key set known only at run time is a `Schema.declare` with a membership guard (`LookupTable`'s `keys`), which exports as an unconstrained JSON Schema (`toJsonSchemaDocument`'s gotchas): keep it out of a schema that is exported as JSON Schema, such as an MCP tool's input or output, and use `Schema.Literals([…])` there.
- Every id kind is its own brand built from the shared identifier pattern (`UserIdSchema`, `DraftIdSchema`,
  `RequestIdSchema`, `ImageIdSchema` in `shared/model/identifiers.ts`), so ids of different kinds cannot be swapped and
  an input decodes its ids into their brands at the boundary; fresh ids come from `newId(DraftIdSchema, random)`.
  Other domain values that travel as text are branded the same way in the model file of their concept, with the
  rule they follow as checks where the model can state it: `ReferenceKeySchema` (`features/drafts/model/reference-images.ts`),
  `LayoutElementIdSchema` (`features/drafts/model/layout-element-id.ts`, its pattern; uniqueness is a layout rule) and
  `ListingCursorSchema` (`shared/model/`). A brand without a check marks provenance only: `PreviewKeySchema`
  (`shared/model/`), `BflJobIdSchema` and `BflPollingUrlSchema` (`features/generations/model/provider-outcome.ts`; the
  BFL adapter's `requirePollingUrl` checks the URL before every request that carries the API key). Verified in 4.1.6.
- An absent optional echoed in an answer stays absent (`Schema.optionalKey` on both sides, spread the input), never
  `null`.

Other anti-patterns:

- Wrapping a service method in another `Effect.gen` just to rename it; return the method directly.
- Calling `Effect.runPromise` inside an effect (nested runtimes lose interruption, tracing and services).
- `Effect.provide(layer)` deep inside library code; provide at the composition root or test boundary.
- `Effect.orDie` / `Effect.die` on expected failures; reserve defects for programmer errors at foreign boundaries.
- `Schema.Any` / `Schema.Unknown` for data you then inspect; model it.
- Accessors like `Service.method(...)` (v3 `Effect.Tag` proxies); use `yield* Service` or `Service.use(f)`.
- A generator that only looks up a service and calls it; use `Service.use((service) => service.op(x))` or `Service.useSync(f)` (under `Effect.fn('name')`, keep the wrapper and pass an arrow that returns `Service.use(…)`, since `Effect.fn` accepts a plain Effect and dropping it would lose the span; under `Effect.fnUntraced` or `Effect.gen`, drop the wrapper, piping any extra `fnUntraced` arguments onto the returned call), and build a layer from a dependency with `Layer.effect(Tag, HttpClient.HttpClient.useSync((httpClient) => new Adapter(httpClient)))`.
- `null` from a port; adapters convert foreign `null` once (`Option.fromNullOr`) and ports return `Option`. Run an effect on an optional value with `Effect.transposeOption(Option.map(found, f))`, lift it into a guard with `Result.fromOption(found, onNone)`.
- `() => { return constant; }`; use `Function.constant(x)`, `Function.constTrue`, `constFalse`, `constNull`, `constUndefined` (also for `void 0`), and `constVoid` (an empty body or a bare `return`) (`studio/prefer-function-constant`; `Function.constant<T>(x)` keeps a widened return type). Keep a lambda when the value must be read at call time (component props), and where a fresh `[]` or `{}` is made per call: the function argument of `Effect.sync`, `Effect.suspend`, `Effect.orElseSucceed`, `Layer.sync`, `Layer.suspend`, `Stream.sync`, `Stream.suspend`, `Stream.orElseSucceed`, `Sink.sync`, `Sink.suspend`, `Channel.sync`, `Channel.suspend`, `Array.makeBy`, `Chunk.makeBy` and `Iterable.makeBy`, as `effect` imports name them (also a bare imported `sync`); a `.sync` of any other object is reported.
- A function that returns a boolean condition of three or more `&&`/`||`/`!` operands (or binds one to a name), or nests predicates in `Option.exists`/`Array.some` lambdas: name each check as a small `Predicate.Predicate<A>` (or `Refinement`) with a one-line doc comment and chain a fixed set with `pipe(first, Predicate.and(second), Predicate.and(third))` or `Predicate.or`, which keep the refinement type only when both sides are refinements (otherwise the result is a plain `Predicate`, and `Predicate.compose` feeds a refinement into the next check and keeps it) (`Predicate.every([…])`/`some([…])` are for a list known only at run time, and `studio/prefer-predicate-combinators` rejects them over an array literal, as it does a `Predicate.and`/`or` call nested in the first argument of another); test a list's length with the Effect guards, never a `.length` comparison (`Array.isReadonlyArrayEmpty`, `Array.isReadonlyArrayNonEmpty`, `Predicate.isTupleOf(xs, 1)` for an exact length, `Predicate.isTupleOfAtLeast(xs, 2)` for a minimum; the length of a string or a byte buffer is not a list's), check fields with `Predicate.Struct({…})` and match a discriminated node with `Match.discriminator` or a shared refinement (`isNodeOfType`, `isIdentifierNamed`) so narrowing survives (`isUnary` in `packages/oxlint-config/src/shared/lib/effect-overloads.ts`). A guard clause (`if (a || b || c) { return … }`) is control flow, not a returned condition, and stays when its operands narrow what follows. `studio/no-long-boolean-expression` enforces the operand count on a returned, arrow-bodied or bound expression (a `const` declared inside a function as a plain name and bound to a `&&`/`||` join counts its operands where it is used; module-level and destructured constants do not), and `studio/prefer-predicate-combinators` rejects the array-literal and nested-call forms, and a predicate callback of `Array.some`, `Array.every`, `Option.exists` or `Option.filter` whose `&&`/`||` body nests another `some`, `every` or `exists`.
- A hand-written check that `effect/Predicate` has a guard for: `x === null`/`!== null`, `=== undefined`/`!== undefined`, `== null`, `=== null || === undefined`, `typeof x === 'string' | 'number' | 'boolean' | 'bigint' | 'symbol' | 'function'` (not `typeof` of a name no binding declares, such as `typeof process`), `typeof x === 'object' && x !== null`, `'key' in x` and `x instanceof Error | Date | RegExp | Map | Set`; use `Predicate.isNull`, `isNotNull`, `isUndefined`, `isNotUndefined`, `isNullish`, `isNotNullish`, `isString` (and the other primitives), `isObjectOrArray`, `hasProperty(x, 'key')`, `isError`, `isDate`, `isRegExp`, `isMap` and `isSet` (`studio/prefer-predicate-guard`). Narrowing is not always the same: `isObjectOrArray` narrows to a record of unknowns or an array of unknowns where `typeof x === 'object' && x !== null` keeps the declared object type (`isObject` and `isReadonlyObject` also exclude arrays), and `hasProperty(x, 'key')` narrows to `x` with an `unknown` `key` where `'key' in x` keeps the union members that declare it; the type check shows where that matters. `instanceof Promise` has no guard: `isPromise` checks for a callable `then` and `catch`, so it admits objects that are no `Promise`, and the guard for any thenable is `isPromiseLike`. `Boolean` as a callback is `Predicate.isTruthy`, and a lambda that only passes its parameter to a guard (`(x) => isFoo(x)`) is the guard itself (`studio/prefer-predicate-callback`). A lambda that only negates or joins guards is `Predicate.not`, `and`, `or`, and one whose guards each check a different field of its parameter (`isFoo(x.a) && isBar(x.b)`) is `Predicate.Struct({ a: isFoo, b: isBar })` (`studio/prefer-predicate-combinators`). A function type `(a: A) => boolean` is `Predicate.Predicate<A>` and `(a: A) => a is B` is `Predicate.Refinement<A, B>` (`studio/prefer-predicate-type`; a type with more parameters, optional ones, type parameters or an assertion is left alone). For a method reference (`codec.preservedMetadata`), `Predicate.isNotUndefined(codec.preservedMetadata)` fails `unbound-method`; `Predicate.hasProperty(codec, 'preservedMetadata')` checks that the key is present, which equals `!== undefined` only under `exactOptionalPropertyTypes` (as here), where an optional key is never present as `undefined`. A function Playwright sends to the page (`page.evaluate`, `addInitScript`, `waitForFunction`, `$eval`, `$$eval`, and every function of `apps/browser-tests/src/features/capture/api/specs/in-page.ts`) travels as source text and may use no import or module constant, `Predicate` included, so those functions keep their plain checks and `studio/no-import-in-page-function` rejects a reference to the module.
- An arrow function that only steps its parameter by one (`(n) => n + 1`, `1 + n`, `(n) => n - 1`, also as a block with one `return`): use `Number.increment` or `Number.decrement` (`BigInt.increment` and `BigInt.decrement` for `1n`), and for a ref replace the whole `MutableRef.update(ref, (n) => n + 1)` call (or `update(ref, Number.increment)`) with `MutableRef.increment(ref)`, `decrement`, `incrementAndGet`, `decrementAndGet`, `getAndIncrement` or `getAndDecrement` by `update`, `updateAndGet` or `getAndUpdate`; pass the ref, or the bare function in place of a data-last call (`studio/prefer-number-step`, `studio/prefer-mutable-ref-step`; the first reports the form even where the Effect UI docs show it, and has no type information, so a string concatenation `(s) => s + 1` is reported too: disable it there with a reason). `Option.isSome(Option.fromNullishOr(x))` and `Option.isNone(...)` (also `fromNullOr`, `fromUndefinedOr`): use `Predicate.isNotNullish`, `isNullish`, `isNotNull`, `isNull`, `isNotUndefined`, `isUndefined`, also for `pipe(x, Option.fromNullishOr, Option.isSome)`, `.pipe(Option.isSome)` and `flow`, and as the bare callback for `(x) => Option.isSome(Option.fromNullishOr(x))` (`studio/prefer-nullish-predicate`).
- `as const`; build a tuple or fixed list with `Tuple.make(…)`, a value with literal fields with its schema's `make`, and read a list of literals from `Schema.Literals(…).literals` (`studio/no-as-const`).

Adapter classes and generic functions (verified in 4.1.6):

- A multi-step operation of an adapter class is a traced field: `readonly add = Effect.fn('SqlCompositions.add')({ self: this }, function* (composition) { … }, Effect.mapError(failure))`. `{ self: this }` binds `this` without a `this` parameter (which `eslint/max-params` would count). A one-step delegation stays a method that returns the effect, as `change` does over `changeStored`. `change` is generic, which an `Effect.fn` field would lose, so `changeStored` is a module-level `Effect.fn` function.
- Field initializers only capture `this`, so they may read constructor-assigned fields at call time, but `perfectionist/sort-classes` orders a field after the fields it references, and public fields sort before private ones; a public operation that needs a private field moves to a module-level function that takes the dependency (`UserStorage`).
- `Effect.fn` loses a generator's type parameters unless the generator is annotated with `Effect.fn.Return<A, E, R>`; with the `{ self: this }` overload they are lost even when annotated, so generic operations are module-level `Effect.fn` functions.
- A deadline, scope or timeout that wraps every call is passed as an `Effect.fn` combinator (`Effect.scoped`, a curried `withDeadline(deadline)`, `Effect.ignore()` called with no arguments).
- Deadlines are `DateTime`s and budgets `Duration`s: `DateTime.addDuration(yield* DateTime.now, wait)`, `DateTime.distance(now, deadline)`, `Duration.isPositive`, `Duration.clamp`. A schedule's `now` metadata is epoch milliseconds; compare it through `DateTime.makeUnsafe(now)`.
- `Effect.matchEffect` only sees typed failures. A query's failed `AsyncResult` carries a `Cause`, so its interruption or defect arrives there too, beside a typed failure; read the typed failure with `Cause.findErrorOption` and give the rest one fallback (`causeFailureMessage` in `call-failure.ts`). A command yields no `AsyncResult`: its body maps a typed failure to the component's message with `Effect.match`, and a body that leaves a typed error gives an unmatched Command, which `$.run` rejects (`@effect/ui` AGENTS.md, "Command results"). Where a handler must always run in an effect, fold with `Effect.matchCauseEffect` the same way.
- `Effect.when(program, condition)` takes an effectful condition, so a plain boolean is lifted with `Effect.succeed`: `Effect.when(emptySiteState, Effect.succeed(Array.isReadonlyArrayNonEmpty(scenario)))` (`preparingState` in `apps/browser-tests/src/app/cli/serve-command.ts`).
- `Effect.repeat(effect, { schedule, times, until })` needs a concretely typed `until`; the generic `Function.identity` makes the result's error and requirements `unknown`, so pass `Function.identity<boolean>`.
- A choice the code makes is a `Schema.TaggedUnion` built where it is decided (`DeletionTargetSchema.cases.Group.make(…)`) and branched with the data-last `DeletionTargetSchema.match({ … })`, which is exhaustive. A read-only contract the Studio publishes may be one too, with its `_tag` on the wire (`StageDefinitionSchema` in `stage-catalog.ts`, the `compose_stage_catalog` output); an input a client sends stays a plain struct. The exception is an internal value that is never encoded or decoded, or a case that holds a union of Schema classes: it is a `Data.TaggedEnum` built with `Data.taggedEnum` (`SaveOutcome` in `save-outcome.ts`, a hand-written union because its `Written` case is empty; `JpegScanStep` in `image-header.ts`), since a Schema constructor rebuilds a member value as the first union class whose fields it satisfies.
- A union whose discriminator is a stored column or a published field other than `_tag` is a `Schema.Union` of plain
  structs piped through `Schema.toTaggedUnion('kind')`, branched with its exhaustive data-last `.match({ … })`:
  listing rows (`ListingRowSchema` in `listing-rows.ts`, `rowCard`). Listing cards (`GenerationCardSchema` in
  `listing-views.ts`) are narrowed with its `guards` (`group-folders.ts`). A stored body that
  omits the discriminator decodes it with `Schema.tagDefaultOmit('single')` (`ListedGenerationSchema`).
- A wire default belongs in the decoding schema, never `?? x` after decoding. A third-party value that may be absent or `null` decodes to an `Option` (`Schema.OptionFromOptionalNullOr(X)`, plus `withConstructorDefault(Effect.succeedNone)` so fakes can leave it out), so foreign `null` stops at the adapter; a constant the foreign wire needs is `Schema.Literal(x).pipe(Schema.withConstructorDefault(Effect.succeed(x)))` filled by `.make`, and a constant it omits is `Schema.tagDefaultOmit(x)`. A response is decoded straight into the domain value by a codec in the adapter (`api/`) derived from the domain schema: the domain holds `Schema.Option(X)` (constructor default none) and the codec overrides the field with `OptionFromOptionalNullOr(X)` (`mapFields(Struct.assign(…))`), renames the foreign keys with `encodeKeys({ bflId: 'id', pollingUrl: 'polling_url' })` and fills an omitted constant with `tagDefaultOmit` where the domain has `Schema.tag` (`BflAcceptedSubmissionSchema`, `BflObservationSchema`), so the domain never sees a foreign key name or `null`.

Lint interactions (`npm run check`):

- Answer every failure of a program in one place with `Effect.match({ onFailure, onSuccess: Function.identity })`, `Effect.matchEffect` or `Effect.catchTags`; `Effect.catch` handles one typed failure channel as a whole (the Promise lint rules that would misread it, `promise/valid-params` and `promise/prefer-await-to-then`, are off).
- `effecttsgo/missing-concurrency-option` requires an explicit `concurrency` on `Effect.forEach` and `Effect.all`, so `{ concurrency: 1 }` stays even though sequential is the default.
- `typescript/unbound-method` rejects point-free schema constructors (`Effect.map(uuid, schema.make)` in `newId`); keep the lambda.

## Rules from the Effect audit

Each rule below failed or partly held in an audit against the installed Effect documentation (run by the [`effect-auditor`](../../agents/effect-auditor.md) agent) and was then fixed across the codebase. The mechanically detectable ones are enforced by house lint rules (`studio/no-detached-effect-run`, `no-effect-promise`, `no-catch-cause`, `no-inline-codec`, `no-fork-in-layer`, `no-encoded-failure-cause`, `no-unsafe-effect-apis`, `effect-fn-span-name`, `require-service-of`, `no-redundant-test-services`, `no-manual-semaphore-permits`, `require-child-process-force-kill`, `no-raw-child-process-spawn`, `require-child-process-stdin`, `effect-ui-test-file-kind`, `no-effect-run-in-components`, `test-host-beneath-app-layers`, `no-immediate-data-last-call`, `prefer-pipe`, `pick-captured-context`); this table records the documentation behind each one.

- **A failure's `cause` never crosses a wire**
  - Effect documentation: `Schema.Defect`: an `Error` encodes to `name`, `message` and optional `cause`
  - Where the Studio applies it: `ServerOnlyCause` in `failure-fields.ts`
- **A field read from its own column never reaches `body` or a wire**
  - Effect documentation: `SchemaGetter.omit`: a getter that always returns `None`, used to exclude a field during encoding; a schema built from the record's `fields` omits it too
  - Where the Studio applies it: `FavoritedAtFromColumn` and `GroupIdFromColumn` in `generation.ts`; `SubmittedGenerationSummarySchema` omits `favoritedAt` and adds `groupId` back as a plain field, since the generate tool reports a member's group
- **Run effects on the application runtime, also from foreign callbacks**
  - Effect documentation: AGENTS.md "ManagedRuntime": build one runtime and use it wherever imperative execution is needed; `Effect.runPromiseWith`, `Stream.toReadableStreamWith`
  - Where the Studio applies it: `file-responses.ts`, `buffered-range-source.ts`
- **Narrow a captured context before providing it**
  - Effect documentation: `Context.pick`: a new context holding only the picked services; `Effect.context` captures the whole context of the fiber, whatever its type argument says (scope, parent span, log annotations, loggers), which `Effect.provide` and the other `provideContext` functions then re-provide; `studio/pick-captured-context` reports it (known gap in the last column)
  - Where the Studio applies it: `pickUserPorts` of `user-data.ts` (the one tuple `UserPorts` derives from), `openedUserData` of `effect-ui-pages.ts`, `detached` of `application-fixture.ts`, and the `Context.pick` captures of `claude.ts` and `site-specs.ts` in browser-tests. Known gap: the rule follows only a variable, the `Effect.map`, `Effect.flatMap`, `Effect.andThen` and `Effect.tap` handler (data-first or first step of the `.pipe` method), an `Effect.contextWith` handler, a direct argument and the expression body of a `Layer.syncContext` thunk; an Effect built from a variable (`Layer.effectContext(Effect.succeed(services))`), a block-body thunk (`() => { return context; }`), the function form `pipe(capture, …)`, a context that leaves the function (as `openedUserData` handing it to `asUser`), other handlers and later pipe steps are not followed, so pick at the capture
- **`Effect.promise` only for Promises that cannot reject**
  - Effect documentation: `Effect.promise`: "The Promise must not reject"
  - Where the Studio applies it: `worker.ts` (`tryPromise` + `Cause.die`), `file-responses.ts`
- **Report a defect before translating it**
  - Effect documentation: `Effect.catchDefect`: report or translate defects at integration boundaries; `catchCause`: defects usually should not be recovered; `studio/no-catch-cause` bans `catchCause*` and `ignoreCause` of `Effect`, `Stream`, `Channel`, `Sink` and `Layer` outside the boundaries that report every cause, and allows `tapCause*`, which observes a cause and leaves it as it was unless the observer itself fails
  - Where the Studio applies it: `image-preview-renderer.ts`, `mcp-caller.ts`
- **Build codecs once**
  - Effect documentation: Schema basics: reuse parsers instead of rebuilding them for every request
  - Where the Studio applies it: `encrypted-credential-vault.ts`, `form-bodies.ts`, `request-log.ts`
- **No background fiber in the shared runtime**
  - Effect documentation: `HttpRouter.toWebHandler` Gotchas: prefer request-local work over indefinite background execution
  - Where the Studio applies it: `domain-event-bus.ts`
- **Bound waits on shared work**
  - Effect documentation: `HttpRouter.toWebHandler` Gotchas: bound waits for shared work with request-local timeouts
  - Where the Studio applies it: `image-codec-permit.ts`
- **`provide` keeps a dependency private, `provideMerge` exposes it**
  - Effect documentation: `Layer.provideMerge`: prefer `provide` when the dependency should stay private
  - Where the Studio applies it: `application-layer.ts`
- **Read a service instead of an `*Unsafe` constructor**
  - Effect documentation: `SecureRandom.randomBytesUnsafe`: for where a service cannot be read; elsewhere use the service
  - Where the Studio applies it: `defect-reporting.ts`
- **Span name matches the function name**
  - Effect documentation: `Effect.fn` guide: "The name string should match the function name."
  - Where the Studio applies it: every `Effect.fn('Owner.name')`
- **`layerNoDeps` and `layer`; `Service.of` for literals**
  - Effect documentation: Layer composition guide; service guide: return an instance using `Service.of`
  - Where the Studio applies it: use-case services, `draft-access.ts`, `stored-user-data.ts`
- **Tests release what they acquire and do not re-provide the test services or a scope**
  - Effect documentation: `Effect.acquireRelease` releases as its scope closes, also when the body failed; `it.effect` runs with the test clock and console, and so does `layer(…)` unless it passes `excludeTestServices: true`, while a top-level `it.live` provides no test services, so providing `TestClock.layer` or `TestConsole.layer` there is allowed (`@effect/vitest` `internal.ts`); a Scene or Story runs without a runtime, layers or a host (`HtmlScene.make` and `Story.make` require only `Scope`), so its file opens no `layer(…)` block with a `TestHost.layer()` (`describe` and `it` are enough); `it.effect` and `it.live` run their body with a `Scope` that closes per run (per generated sample for `.prop`) (`@effect/vitest` `index.ts`), so no body is wrapped in `Effect.scoped`
  - Where the Studio applies it: `documentContainer` and `studioTokens` (`packages/ui/tests/helpers/document-container.ts`), `scoped-application.ts`, `page-lifecycle.test.ts`
- **Stopping a child process has a time limit**
  - Effect documentation: `ChildProcess` `KillOptions.forceKillAfter`: without it, termination waits for the process with no time limit
  - Where the Studio applies it: `site-dev-server.ts`, `tool-run.ts` (`apps/browser-tests/`), `tool-run.ts` (`packages/sites-checkout/`), `scripts/lint-run.ts` (`packages/oxlint-config/`, shared by `lint-rule.ts` and `lint-fix.ts`), `checkout-heads.ts` and `worktree-disk.ts` (`packages/harness-kit/src/features/worktree/api/`) and `codegraph-sync.ts` (`packages/harness-kit/src/features/codegraph/api/`), whose session-start deadline counts on the bound
- **A spawned process sets `stdin`**
  - Effect documentation: `ChildProcess.make` options: `stdin` defaults to `"pipe"`, also when given `undefined` (`ChildProcess.ts`; `NodeChildProcessSpawner.ts`), and the spawner never closes a pipe nothing writes to (`NodeChildProcessSpawner.ts`), so a child that reads its standard input blocks; set `stdin: 'ignore'` where the child reads nothing, `'inherit'` or a stream where it does. `make(command, args?, options?)` and `make(command, options)` are told apart at run time by whether the second argument is an array (`ChildProcess.ts`), so a name bound to an array is the arguments, not the options. A command that is the destination of `ChildProcess.pipeTo` has its `stdin` replaced by the source's stream only when `to` is absent or `'stdin'`; `to: 'fd3'` keeps the destination's own `stdin` (`NodeChildProcessSpawner.ts`; `studio/require-child-process-stdin`)
  - Where the Studio applies it: the spawns of `apps/browser-tests/`, of `packages/oxlint-config/` tests and of its `scripts/lint-run.ts` (which `lint-rule.ts` and `lint-fix.ts` run Oxlint through), which reads each run's standard error apart
- **Child processes are spawned only through the shared process primitive of `@studio/effect-kit`, or `ChildProcessSpawner`'s helpers (`exitCode`, `string`, `lines`, `streamString`, `streamLines`: they discard `stderr` until `stdout` ends, unless `includeStderr`, and `exitCode` discards both until the process exits), except in the two places of `@studio/oxlint-config`, which cannot depend on it**
  - Effect documentation: A piped `stdout` or `stderr` that nobody reads fills its pipe and blocks the child, and one read to its end before the other leaves the second full. Whether a raw handle is drained is a property of how data flows through the code, which no lint rule can prove (a handle passed to a function, a stream held in a variable and an interrupted read all defeat the syntax tree), so the primitive owns the handle and reads every piped output concurrently to its end, and the helpers drain what they do not return (`ChildProcessSpawner.ts`, `make`); `studio/no-raw-child-process-spawn` bans `spawn` elsewhere, also `yield*` of a command, which spawns it, and a command given to an `Effect` function that runs it; the rule's documentation (`packages/oxlint-config/src/app/lint/no-raw-child-process-spawn.ts`) lists what it counts as run and as only held; `ChildProcessSpawner.make` implementations are allowed; the one module that spawns is `runProcess` (allowed in `packages/effect-kit/vite.config.ts`), and the CLI test and `scripts/lint-run.ts` of `@studio/oxlint-config`, which cannot depend on the primitive, are allowed in that package's `vite.config.ts`
  - Where the Studio applies it: the spawns of `apps/browser-tests/`, `packages/sites-checkout/` and `packages/harness-kit/`
- **An Effect UI component runs no effect itself**
  - Effect documentation: `@effect/ui` AGENTS.md: side effects are Commands and Subscriptions "that the runtime runs for you"; `Effect.run*` and its `*With` variants, imported under any name, bypass that runtime
  - Where the Studio applies it: `no-effect-run-in-components` (every module that defines a component)
- **Each Effect UI test file is of one kind**
  - Effect documentation: `@effect/ui` AGENTS.md: test a component's logic as a `Story`, its view as a `Scene` and a wrapper with its headless part as a `Play`
  - Where the Studio applies it: `effect-ui-test-file-kind`: `*.play.test.ts`, `*.scene.test.ts`, `*.story.test.ts`
- **`TestHost.layer()` goes beneath the app's layers**
  - Effect documentation: `TestHost` Gotchas: provide the host beneath the app's Layers, as in `Backend.layer.pipe(Layer.provideMerge(TestHost.layer()))`; a Layer merged beside it runs its fibers on the default scheduler, and `settle` can return before they do
  - Where the Studio applies it: `test-host-beneath-app-layers`: `appLayer.pipe(Layer.provideMerge(TestHost.layer()))` in the Site's play and content tests
- **Apply a data-last helper of a data module only as a function value, never on the spot (`studio/no-immediate-data-last-call`)**
  - Effect documentation: `String` helpers (`node_modules/effect/src/String.ts`): a helper that takes arguments besides the string (`endsWith`, `includes`, `slice`, `match` and the rest) is data-last, so apply one with `pipe(file, String.endsWith('.ts'))`, never as `String.endsWith('.ts')(file)`. Most of them are data-last only (`replace`, `replaceAll`, `endsWith`, `includes`, `slice`, `padStart` and the rest are a plain curried arrow), so `String.replaceAll(text, '\\', '/')` fails with TS2554 ("Expected 2 arguments") and is `pipe(text, String.replaceAll('\\', '/'))`; the same goes for the method calls `effect-tsgo(prefer-effect-string)` flags: `text.slice(0, 8)` is `pipe(text, String.slice(0, 8))`, not `String.slice(text, 0, 8)` (TS2554); only `concat`, `split`, `at`, `charAt`, `charCodeAt`, `codePointAt`, `search`, `takeLeft`, `takeRight`, `stripMarginWith` and `noCase` are duals that also take the string first; `match`, `indexOf` and `lastIndexOf` return an `Option` and `repeat` normalises its count, unlike the native methods. `dual` (`Function.dual`): a dual helper also takes the data first (`Predicate.isTagged(value, 'Tag')`, `String.split(value, '/')`), and a dual called with its data is not on the spot (`Option.getOrElse(maybe, f)(…)`); a constructor that returns a function (`Array.makeEquivalence`) is built once in a module constant
  - Where the Studio applies it: `DATA_MODULES` in `packages/oxlint-config/src/app/lint/no-immediate-data-last-call.ts`; a helper that takes its configuration first and returns a `dual` (`Option.containsWith(equivalence)(self, a)`, `Order.min(order)(a, b)`; `CONFIGURED_DUALS`, generated from the installed Effect) is not reported, except when its result is called again (`Option.containsWith(equivalence)(a)(self)`); `String.endsWith('.ts')` as a value stays (`Array.filter(files, String.endsWith('.ts'))`)
- **Make a helper call whose subject is a `pipe` a step of that pipe (`studio/prefer-pipe`)**
  - Effect documentation: `Function.dual` (`node_modules/effect/src/Function.ts`) and the `dual` helpers of the modules of `effect` (`Array`, `Option`, `String`, `Effect`, `Layer`, `Stream`, `Scope`, `Context`, `Schema`, `cli/Flag`, …) and of the other Effect packages the workspace imports: `@effect/platform-node` (`NodeRuntime.runMain`, which `effect`'s `Runtime.makeRunMain` builds as `dual((args) => Effect.isEffect(args[0]), …)`), `@effect/ui` (`Command.map`, `as`, `match`, `afterRefetch`, `UiStruct.evolve`, `Mount.map`) and `@effect/ai-anthropic`. A dual takes its data first or last, so `Option.getOrElse(pipe(xs, Array.head), f)` is `pipe(xs, Array.head, Option.getOrElse(f))`, and `Array.sort(pipe(…), order)` is `pipe(…, Array.sort(order))`; the same holds for the method form (`xs.pipe(…, Option.getOrElse(f))`). A unary helper of `effect` that takes its data alone is a step by name (`String.trimEnd(pipe(…))` is `pipe(…, String.trimEnd)`, likewise `Array.fromIterable`, `Option.getOrThrow`, `Layer.build`, `Flag.optional`); the other packages list no unary steps, and `NodeRuntime.runMain(pipe(…))` is `pipe(…, NodeRuntime.runMain())`, since a bare `runMain` step fails `strict-void-return`. `Effect.fromOption` is both: a dual with an optional `onNone` that returns the error (`internal/effect.ts`: `args.length >= 2` or `Option.isOption(args[0])`) and a unary step. A call counts as data-first only when the syntax tree proves it: it passes more arguments than the widest data-last overload takes (`Effect.forEach(pipe(…), f, { concurrency: 1 })`, whose data-last form takes `(f, options)`), or as many as the dual's `args.length >= N` or number asks for; it passes a function expression where the dual tells a function from options (`typeof args[1] === "function"` of `Effect.forEach`); or the helper is one whose dual tells its forms by the first argument and whose data-last form takes an options object or a literal first (`isEffect(args[0])` with `forkChild`-like or `runMain` declarations), read from the declarations. Only the alternatives of a predicate joined by OR count as proof: `isStream(args[0]) && isStream(args[1])` (`Stream.merge`) proves nothing alone. A first argument a `pipe` can build (a string, a number, a boolean, a function, an array, a template literal, a `Scope`) is no proof from the declaration, so the helpers whose data-last form takes one first are on a reviewed list with a one-line reason each (`REVIEWED_HELPERS` of `effect-signatures.ts`), and each is proven by the rest of the call: `Effect.catchTag(pipe(…), 'Tag', f)` and `Effect.withSpan(pipe(…), 'name')` by a string, template literal or array second (`STRING_ARGUMENTS`; the data-last form has a function or options there), `Effect.replicateEffect(pipe(…), 3)` by a numeric literal second (`NUMBER_ARGUMENTS`), and `Effect.forkIn` and `Effect.fromOption` by the argument count alone, so `Effect.withSpan(pipe(prefix, String.concat('.load')))` and `Effect.replicateEffect(pipe(n, Number.increment))`, whose pipe is the data-last name or count, stay. Only `Effect.catchTags`, `forkChild`, `forkDetach` and `forkScoped` (a record of handlers or an options object first) are told by the first argument alone, as are the helpers whose declarations show an options object or a literal there. What cannot be proven without types stays: a dual that tells its forms by `isEffect(args[1])` (`Effect.zip(other.pipe(…), { concurrent: true })`, `race`, `zipWith`) takes a `pipe` as the `that` of its data-last form, so only the count rule reports it; `HttpClientRequest.bodyText(pipe(parts, Array.join('\n')))` and `Effect.forEach(pipe(…), f)` with `f` a name stay, and so do a helper bound to a local name first and a call with a spread. Constructors that wrap a value (`Effect.succeed`, `Option.some`) take no data and stay. A nest of more than two data-first calls is reported too (`nestedCalls`). `Array.reduce` and `Array.reduceRight` stay data-first, even over a `pipe` (`Array.reduce(pipe(…), initial, f)`, which is not reported): `unicorn/no-array-reduce` takes their data-last form for the native method and refuses it with advice to write a `for` loop, which does not apply
  - Where the Studio applies it: `packages/oxlint-config/src/shared/lib/effect-helper-names.ts`, generated by `npm run generate:effect-helpers` (`packages/oxlint-config/scripts/generate-effect-helpers.ts`) from the syntax trees (`oxc-parser`) of every module of the installed `effect/src`, `@effect/platform-node`, `@effect/ui` and `@effect/ai-anthropic` (`HELPER_PACKAGES` of `src/shared/effect-packages.ts`; the helpers of the last three are listed as `@effect/ui/Command.map`) except `internal/` and the folder indexes, including aliased exports (`export { catch_ as catch }`), the `dual` predicates of `internal/*.ts` and the alias chain into other packages (`@effect/platform-node-shared`, `effect/Runtime`); `tests/shared/lib/effect-helper-names.test.ts` fails when the installed Effect and the tables differ, naming the stale tables and the entries added and removed across them; `tests/shared/lib/effect-helpers.test.ts` probes the installed runtime independently of the parser (each listed dual returns a function from one argument fewer; every dual of the pure data modules is listed); the configured-dual probe only checks the listed members (each returns a function, and that a function again) except the two `SCHEMA_CONFIGURED` ones, which need a schema to build, so it finds a false member but no missing one, and a builder whose result is callable passes it: `OVERLOADED_ONLY` keeps the six known plain overloads out

Telemetry leaves the Worker through its logs: ChatGPT Sites exposes Worker logs only, and Cloudflare's tracing and OTLP export are configured on the Cloudflare account, which the platform owns. Each measured call therefore logs `studio_tool_call` or `studio_provider_call` with its outcome and `durationMs` when it ends (`recordCall` in `call-metrics.ts`), next to its `Metric` update. Spans (`Effect.fn`, `Effect.withSpan`) are not exported; they name the frames of Effect's stack traces. A new measurement follows the same shape: one log line per finished call, written by the request that made it.

## SQL records

Records live in D1 through `effect/sql`; the Worker opens a `D1Client` per request (`src/app/d1-database.ts`), tests an in-memory `SqliteClient` (`tests/helpers/memory-database.ts`), both with `SQL_NAMING` (`src/shared/api/database/sql-naming.ts`).

- **A `batch` is the atomic unit: D1 runs no transactions**
  - Effect documentation: `D1Client.make`: transactions are not supported (they die); `batch` runs its statements as one atomic D1 batch
  - Where the Studio applies it: `SqlSchemaMigrator.apply` (a migration and its ledger row in one batch); `SqlGenerationGroups.start` (a generation joins a new group, and the group record and the repeat that joins it are stored, through `RecordDatabase.atomically`); `memoryDatabase` runs the same statements in one SQLite transaction
- **An atomic write to one row is one statement**
  - Effect documentation: `SqlClient` template statements; SQLite `ON CONFLICT … RETURNING`
  - Where the Studio applies it: claim: `INSERT … ON CONFLICT DO NOTHING RETURNING`; save: the upsert's `WHERE generations.status <> 'Deleted' OR excluded.status = 'Deleted'` keeps tombstones and its `CASE` clears a tombstoned favorite (`sql-generations.ts`); favorite and unfavorite: one `UPDATE … RETURNING` each that refuses tombstones (`sql-generation-favorites.ts`); the save keeps `group_id` and an unlisted member (`sql-generations.ts`); compare-and-swap on the stored body, retried on `StorageConflictError` (`SqlCompositions.change`, which every write of a stored draft goes through)
- **Reads decode through the record's `Schema`**
  - Effect documentation: `SqlSchema.findAll`, `findOneOption`: encode the request, decode each row
  - Where the Studio applies it: `sql-compositions.ts`, `sql-generations.ts`, `sql-generation-favorites.ts`, `sql-generation-groups.ts`, `sql-preview-dimensions.ts`, `encrypted-credential-vault.ts`
- **A listing pages by keyset, newest first**
  - Effect documentation: `SqlSchema.findAll` with a `Schema.Option` request: the request is encoded before the query runs
  - Where the Studio applies it: one index per listing order (migrations `0006-newest-first-listings.ts` and `0008-image-and-group-listings.ts`, partial where the listing selects a subset); `ORDER BY <time> DESC, draft_id DESC, request_id DESC LIMIT ROWS_PER_PAGE` (one row more than `PAGE_LIMIT` tells whether a next page exists), `rowsAfter` for the position after the cursor and `pageOf` for the page (`listing-rows.ts`); the cursor is the `ListingCursor` brand (`ListingCursorSchema` in `shared/model/listing-cursor.ts`), an opaque `StringFromBase64Url` of the JSON position (`CursorPositionSchema` in `features/generations/api/listing-cursor.ts`), decoded once with `Schema.decodeResult`
- **Reading the schema status writes nothing**
  - Effect documentation: None in Effect: SQLite and D1 list their tables in `sqlite_master`
  - Where the Studio applies it: `SqlSchemaMigrator.hasLedger`; only `migrate` creates the ledger; `tests/app/d1-database.test.ts` reads the status of a fresh D1 database
- **A client built under `Effect.scoped` stays usable afterwards**
  - Effect documentation: None: an implementation fact of 4.1.6, where `D1Client.make` declares a scope but registers no finalizer
  - Where the Studio applies it: `openD1Database`; `tests/app/d1-database.test.ts` guards the reliance against workerd

## v3 to v4 pitfalls

- **`Context.Tag`, `Context.GenericTag`, `Effect.Tag`, `Effect.Service`**
  - v4.1.6: `Context.Service<Self, Port>()(id)` or `Context.Service<Self>()(id, { make })`
- **`Effect.Service` `.Default`, `dependencies`**
  - v4.1.6: write `static readonly layer = Layer.effect(this, this.make)` + `Layer.provide`
- **`FiberRef`**
  - v4.1.6: `Context.Reference`, `References.*` (e.g. `References.MinimumLogLevel`)
- **`Either`, `Effect.either`**
  - v4.1.6: `Result`, `Effect.result`
- **`catchAll`, `catchAllCause`, `catchAllDefect`, `catchSome`**
  - v4.1.6: `catch`, `catchCause`, `catchDefect`, `catchFilter`
- **`Effect.fork`, `Effect.forkDaemon`**
  - v4.1.6: `Effect.forkChild`, `Effect.forkDetach`
- **`Layer.scoped`**
  - v4.1.6: `Layer.effect` (scope is handled; `Layer.scoped` no longer exists)
- **`Runtime<R>`, `Runtime.runPromise(runtime)`**
  - v4.1.6: `ManagedRuntime.make(layer)`; `Runtime<R>` removed
- **`Schedule.intersect` / `union` / `andThen`**
  - v4.1.6: `Schedule.min([…])` / `Schedule.max([…])` / `Schedule.concat`
- **`@effect/platform` `HttpClient`, `@effect/rpc`**
  - v4.1.6: `effect/http`, `effect/rpc` (beta-era `effect/unstable/*` paths are gone)
- **`@effect/experimental/Reactivity`**
  - v4.1.6: `effect/reactivity` (`Reactivity`, `Atom`, `AtomRpc`)
- **`effect/TestClock`, `it.scoped`**
  - v4.1.6: `effect/testing` `TestClock`; `it.effect` already provides `Scope`
- **Schema `Literal('a','b')`, `Union(A, B)`**
  - v4.1.6: `Literals(['a','b'])`, `Union([A, B])`
- **Schema `filter`, `transform`, `parseJson`, `decodeUnknown`**
  - v4.1.6: `check(makeFilter(…))`, `decodeTo(…, SchemaTransformation…)`, `fromJsonString`, `decodeUnknownEffect`
- **`Schema.optionalWith({ default })`**
  - v4.1.6: `Schema.withDecodingDefault(Key)` / `withConstructorDefault`
- **`JSONSchema.make`**
  - v4.1.6: `Schema.toJsonSchemaDocument`

Also: nested `Effect.provide` now reuses layers built by an enclosing provide; use `Layer.fresh` or `Effect.provide(layer, { local: true })` to opt out.

Three points about `Option` and `Result`, checked against Effect 4.1.6 with a scratch type check under the repository's `exactOptionalPropertyTypes`:

- There is no `Option.forEach` (TS2339). To run a side effect for a present value, write `Option.match(option, { onNone: Function.constVoid, onSome })` (`onNone: Function.constVoid` in `packages/oxlint-config/src/app/lint/child-named-messages.ts`, `component-name-prefix.ts` and many more places); in an effect, `Option.match` to `Effect.void` as in `startWorkspaceSession`.
- `Match.orElse(Option.none)` infers `Option<unknown>` and fails TS2375 under `exactOptionalPropertyTypes`; `studio/no-untyped-option-none-fallback` reports it. Write `Match.orElse(Option.none<T>)`.
- `Array.filterMap` takes a function that returns a `Result`, not an `Option` (`node_modules/effect/src/Array.ts`): keep a value with `Result.succeed(value)` and drop an element with `Result.failVoid`, as `Array.filterMap(entries, (entry) => { return isReady(entry) ? Result.succeed(entry.name) : Result.failVoid; })`. To drop an element whose lookup is an `Option`, convert it with `Result.fromOption(option, Function.constVoid)`. The same holds for the other helpers that take a `Filter` (`Array.partition`, `Record.filterMap`, `Stream.filterMap`, `Effect.filterMap`, …); `Record.filter` and `HashMap.filter` take a predicate. An `Option` returned there is a type error (TS2345), whose text blames `exactOptionalPropertyTypes` and suggests adding `undefined`: the fix is the `Result` above, not the option.

## SQL boolean columns

`Schema.BooleanFromBit` encodes `true`/`false` as `1`/`0` (`node_modules/effect/src/Schema.ts`); it is the encoding `Model.BooleanSqlite` uses. SQLite and D1 store no booleans, and whether a driver binds a JavaScript boolean depends on the runtime: `node:sqlite` of Node.js 26.0.0 refuses one, that of 26.13.1 binds it as 1 or 0. So a row is encoded through a column `Schema` before it reaches `sql.insert`, never bound as built: `RecordColumnsSchema` in `src/features/generations/api/generation-rows.ts` encodes every generation and group row (`is_listed` through `Schema.BooleanFromBit`) for claims, saves and grouping, and `tests/features/generations/api/generation-rows.test.ts` checks the encoded bits on any Node.js version.

## Cloudflare Workers notes

- `src/` never imports `@effect/platform-node`; use `FetchHttpClient.layer`, `*.layerWebCrypto`, Web streams.
- Build long-lived handlers (`HttpRouter.toWebHandler`) at module scope; layer construction must not need request-time I/O. Fibers started inside `fetch` capture that request's context (`HttpRouter.d.ts` Gotchas).
- The runtime keeps no background fiber: work that reacts to an event runs in the request that causes it (the domain event log is written at publish). Anything needing timers (`Logger.batched`, `LayerMap` idle TTL, periodic metric/trace exporters) is not used.
- Bound every wait on work other requests share with a request-local timeout (`HttpRouter.toWebHandler` Gotchas), and take any limit shared across Workers requests (a permit, a rate slot) through the fair permit line of `src/shared/lib/fair-permit-line.ts` (`fairPermitLine({ permits, checkInterval, maxWait, staleAge })`, whose `withPermit(busy)` runs one effect and fails with `busy()` when the wait runs out) instead of a new `Semaphore`, queue or lock. The codec permit is a one-permit line behind the `CodecPermit` service (`withPermit(busy)`). Waiters take permits in arrival order without a wake-up: each request draws a ticket from the line's `Ref` under `Effect.acquireUseRelease`, repeats a check on `Schedule.spaced(checkInterval)` until its ticket is among the first `permits` of the line, and leaves the line on exit or interruption; a ticket in the first `permits` stays there until its work ends, so heading the line is the permit and no `Semaphore` guards it. Every age is read from the monotonic clock (`Clock.monotonicTimeNanos`, never the wall clock, which can step): a waiter that is not at the head gives up once its own ticket is older than `maxWait`, and a check drops the tickets that never held a permit once they are older than `maxWait` plus one check interval (workerd does not fire `request.signal` for a client that disconnects before the Worker has started its response, so a waiter's fiber is not always interrupted) and the tickets that held one once they are older than `staleAge`, which must cover the longest wait, one check interval, the I/O under the permit (`MAX_PERMIT_IO`, with `Effect.timeoutOrElse` outside the uninterruptible region; `readBytes` in `r2-asset.ts` reads the body through `getReader` into one allocation of the object's size and releases the reader with `cancelStream`, which starts the cancel without waiting for it, so an interrupted read stops; a reference's fetch and read both stay interruptible, with `Effect.uninterruptibleMask` covering only the hand-off between them, and the fetched body is released with `Effect.ensuring`) and the CPU-only work bounded by the Workers CPU limit (every storage write runs outside the permit; the age assumes the wall time under it stays within that limit, since awaits interleave other requests' CPU), so a request whose fiber stopped running without leaving the line blocks the line only that long. `Semaphore` permits are never taken and released by hand (`take`, `takeIfAvailable`, `release`, and the `releaseAll` effect; `studio/no-manual-semaphore-permits` in `src/`): `withPermits` or `withPermitsIfAvailable` hold them for exactly one effect. A request never waits to be woken by another request (`Semaphore.take`, `Deferred.await`, `Queue.take` on state shared across requests): the wake-up runs in the waking request's I/O context, and workerd drops it once that request has answered, so the waiter hangs until its timeout. The waiter checks on its own timer instead.
- Do not leave background fibers running after the response; prefer request-scoped work (`McpServer.layerHttpRequestScoped`; the router's handler interrupts a request's fiber when the client aborts).
- `HttpServerRequest.schemaBodyForm` requires `FileSystem` and `Path`: not available on Workers. Read a form with `request.multipartStream` (`Multipart`, as `request-form.ts` does) or decode `FormData` with `Schema.fromFormData`.

## Reference index

- [references/official-core.md](references/official-core.md): Effect, gen/fn, errors and reasons, services/layers, LayerMap, ManagedRuntime, Scope, concurrency, Schedule, Stream, time, Config/Redacted, observability.
- [references/official-schema.md](references/official-schema.md): Schema v4 structs, classes, tagged unions, brands, checks, transformations, JSON and form codecs, JSON Schema, TestSchema and property tests.
- [references/official-platform.md](references/official-platform.md): `effect/http`, `effect/rpc`, `effect/reactivity`, `effect/ai` MCP, `effect/crypto`, `effect/encoding`, testing utilities, Workers caveats.
- [references/primitive-map.md](references/primitive-map.md): where to look for an existing primitive before hand-writing one, by task: the modules of `effect`, its first-party subpaths, Effect UI and the Node.js platform, and the commands that search their source and guides.
- [references/community-patterns.md](references/community-patterns.md): production patterns from community codebases (service module shape, bindings as services, Workers runtime lifetimes, the AtomRpc loop of other codebases, testing, observability), translated to 4.1.6 names, each with a fit-for-Studio note.
- [references/community-sources.md](references/community-sources.md): annotated bibliography of the community guides and codebases, with versions and quality ratings.

Primary sources: `node_modules/effect/AGENTS.md`, `node_modules/effect/ai-docs/src/`, https://effect.website/docs/v4/, https://github.com/Effect-TS/effect/blob/main/MIGRATION.md, https://github.com/Effect-TS/effect/tree/main/migration.
