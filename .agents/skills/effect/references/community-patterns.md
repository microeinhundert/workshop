# Effect community patterns (production-proven, adapted to Effect 4.1.6)

This file collects patterns from community guides and real Effect v4 codebases. They are distilled for Studio, a Cloudflare Worker built on Effect UI and `effect@4.1.6`. Sources are annotated in [community-sources.md](community-sources.md). The official API reference is in the `official-*.md` files.

**Verification legend.**

- ✅ means the export was checked in `node_modules/effect/src` of this checkout (4.1.6).
- ⚠️ means it was not verified; check it before use.

Snippets follow Studio conventions (arrow functions, `Effect.fn`, JSDoc omitted for brevity). They are sketches, not drop-in code.

## 0. Read this first: community material drifts from 4.1.6

Most "v4" posts and repos were written against the 4.0 betas. Translate them as follows:

| You will see (beta / v3)                                                   | Use in 4.1.6                                                                                            |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `effect/unstable/http`, `effect/unstable/httpapi`, `effect/unstable/rpc`   | `effect/http`, `effect/http-api` (hyphen), `effect/rpc`, `effect/reactivity`, `effect/observability` ✅ |
| `ServiceMap.Service` (beta), `Context.Tag`, `Effect.Tag`, `Effect.Service` | `Context.Service<Self, Shape>()("id")` ✅ plus an explicit `Layer.effect` (no auto `.Default`)          |
| `Schema.TaggedErrorClass` / `Schema.ErrorClass` (beta)                     | `Schema.TaggedError<Self>()(tag, fields, annotations?)` ✅ (the beta names do not exist)                |
| `Schema.Defect` (value)                                                    | `Schema.Defect()` (function) ✅                                                                         |
| `Either`, `Effect.either`                                                  | `Result`, `Effect.result` ✅                                                                            |
| `catchAll` / `catchAllCause` / `catchAllDefect` / `catchSome`              | `Effect.catch` / `catchCause` / `catchDefect` / `catchFilter` ✅                                        |
| `fork` / `forkDaemon`                                                      | `Effect.forkChild` / `Effect.forkDetach` ✅                                                             |
| `Layer.scoped`, `Layer.unwrapEffect`                                       | `Layer.effect` (accepts scoped effects), `Layer.unwrap` ✅                                              |
| `Schedule.intersect` / `union` / `both` / `either`                         | `Schedule.max([...])` (all must recur) / `Schedule.min([...])` (any recurs) ✅                          |
| `Cause.failures`, tree causes                                              | flat `cause.reasons` + `Cause.isFailReason` ✅                                                          |
| `FiberRef`, `Effect.locally`                                               | `References.*` (`MinimumLogLevel`, `CurrentLogLevel`) + `Effect.provideService` ✅                      |
| `@effect-atom/atom-react`, `Result` (atom)                                 | `effect/reactivity` (`Atom`, `AsyncResult`, `AtomRpc`) ✅; React glue `@effect/atom-react`              |
| `TestClock` from `effect`                                                  | `effect/testing/TestClock` ✅                                                                           |
| `Schema.Literal("a","b")`, `Union(A,B)`, `parseJson`                       | `Schema.Literals([...])`, `Schema.Union([...])`, `Schema.fromJsonString` ✅                             |

Two more points:

- **Semantic change.** In v4, `Effect.catch`, `retry`, `result` and `option` do not recover when the cause contains a defect. Use `catchCause` to handle the whole cause (Effect `MIGRATION.md`).
- **Stability.** The `effect/http`, `effect/rpc` and `effect/reactivity` modules are still `@stability unstable` ✅. Minor releases may break them, so pin exact versions, as Studio already does.

---

## 1. Architecture and services

### 1.1 One service module shape: errors → tag → make → layer

**Rationale.** In t3code, dfx and opencode, every service module has the same rhythm. A reader learns it once.

- Studio: a service its module implements infers its shape from `make` (`Context.Service<Self>()(id, { make })`); a port names it with an interface right above it, never inline (`house/consistent-service-definition`).
- Dependencies are resolved in `make`, never passed as `make` parameters.
- Methods close over those dependencies, so every method has `R = never`.

```ts
import { Context, Effect, Layer } from 'effect';

interface DraftLoader {
  readonly load: (draftId: DraftId) => Effect.Effect<Draft, DraftNotFound>;
}

export class Drafts extends Context.Service<Drafts, DraftLoader>()('studio/drafts/Drafts') {}

const make = Effect.gen(function* () {
  const compositions = yield* Compositions;

  const load = Effect.fn('Drafts.load')(function* (draftId: DraftId) {
    return yield* compositions.read(draftId);
  });

  return Drafts.of({ load });
});

export const layer = Layer.effect(Drafts, make);
```

- **Names.**
  - Layers: `layer`, `layerTest`, `layerConfig`. Not `Live` or `Default`; that is the official v4 convention.
  - Tag id: a namespaced string such as `"studio/area/Name"`. The string is the runtime identity, so collisions silently share a slot (`Context.Service` docs ✅).
  - Refer to the service type as `Drafts['Service']` rather than a separate `DraftsShape` (t3code `docs/internals/effect-services.md`).
- **Don'ts.**
  - No `make = Effect.succeed(...)`. Use `Layer.succeed` / `Layer.sync` for pure services (t3code).
  - No `yield* (yield* Foo).bar()`. Bind the service to a variable first (opencode AGENTS.md).
- **Fit for Studio?** Yes, this is the target shape. It matches Studio's role layout: ports in `*/model/`, one per file named after it (`generation-repository.ts`), adapters in `*/api/`, layers in `app/studio-layer.ts`. Keep the tag in the port module and the `layer` in the adapter module.

### 1.2 Composition root: build the graph once, provide at the edge

**Rationale.** dfx `gateway.ts`, t3code `connection/runtime.ts` and beep `*.layer.ts` all assemble one root.

- Use `Layer.mergeAll(...)` for siblings and `Layer.provideMerge` / `Layer.provide` for dependencies.
- Keep private dependencies inside a sub-layer: `Layer.effect(X, make).pipe(Layer.provide(Internal))`. That keeps the public type to `Layer<X, E, PublicDeps>`.
- Store parameterised layers in a module constant. Layers memoise by reference.
- v4 shares the MemoMap across `Effect.provide` calls automatically. Opt out with `Layer.fresh` or `Effect.provide(layer, { local: true })` ✅.

```ts
const StudioLive = Layer.mergeAll(Drafts.layer, Generations.layer, Results.layer).pipe(Layer.provideMerge(Storage.layer), Layer.provide(Clock.layer));
```

**Fit for Studio?** Yes, in `src/app/studio-layer.ts`.

The per-user part of Studio's graph is not a layer: `UserData.open(userId)` returns the user's repositories as a `Context`, which `asUser` provides around each use-case call, while the application layer is built once per isolate. If opening a user's repositories ever gets expensive, consider `LayerMap.Service` ✅ keyed by user id. Today that is unnecessary, because R2 adapters are cheap.

### 1.3 Service-driven development and ports

**Rationale.** effect-solutions and Barake's RULES.md recommend writing the leaf contracts first: storage, generator, clock, ids. Write the orchestration against them, then implement the adapters.

- Swap real I/O for `Layer.succeed(Port, Port.of({...}))` in tests. No module mocks; cloudstash decision 0005 bans them.

**Fit for Studio?** Yes. This is the hexagonal rule restated in Effect terms.

### 1.4 `ManagedRuntime` / `run*` only at boundaries

**Rationale.** In t3code, Barake and opencode, `Effect.run*` appears only in entry points: the Worker `fetch`, HTTP boundary glue, and the atom runtime. Never call it inside Effect code. Bridge callbacks with `Effect.callback`, `Queue`, `Deferred` or `FiberSet`.

**Fit for Studio?** Yes. Allowed places are `worker.ts` (the `ManagedRuntime` of the isolate and its router handler), `defect-reporting.ts`, `features/results/api/buffered-range-source.ts`, and the browser entry: `projects/studio/apps/site/src/app/ui/hydrate-entry.ts`, which forks the hydrated app, and `projects/studio/apps/site/src/app/ui/page-lifecycle.ts`, which interrupts it as the page goes, and the widget entry `projects/studio/apps/site/src/app/ui/widget-entry.ts`, which forks the mounted `WidgetApp`. A foreign callback that must run an effect (an `ErrorReporter`, a `ReadableStream` source, a body reader, a DOM listener) runs it on the calling fiber's services with `Effect.runPromiseWith(services)` or `Effect.runSyncWith(services)`, the services captured with `Effect.context()` or read from the reporting fiber: `defectReporter` in `projects/studio/apps/site/src/app/http/defect-reporting.ts`, `projects/studio/apps/site/src/features/results/api/buffered-range-source.ts`, and the `message` listener of the MCP Apps window bridge (`projects/studio/apps/site/src/shared/client/mcp-apps/mcp-apps-window-bridge.ts`), which warns on the console of a host message it cannot read (`house/no-detached-effect-run` rejects every `Effect.run*` and `Stream.toReadableStream` that takes no services, however it is reached: the member form, an aliased or namespace import of `effect` or `effect/Effect` (`Fx.runPromise`, `effect.Effect.runPromise`), a function imported by name (`import { runPromise } from 'effect/Effect'`, reported at the import) and a destructuring (`const { runPromise } = Effect`); write the member form, which reads as the boundary it is). Tests run their stubs' foreign callbacks themselves, and `tests/**` turns the rule off for them.

### 1.5 Wrapping a Promise SDK

**Rationale.** effect-solutions (draft chapter) gives the shape. Expose one `use` method. It maps every rejection to one tagged error and threads an `AbortSignal` so interruption cancels the call.

```ts
const use = Effect.fn('Generator.use')(function* <A>(call: (signal: AbortSignal) => Promise<A>) {
  return yield* Effect.tryPromise({
    catch: (cause) => {
      return new GeneratorError({ cause });
    },
    try: call,
  });
});
```

`Effect.tryPromise({ try: (signal) => …, catch })` passes an `AbortSignal` that fires on interruption ✅.

**Fit for Studio?** Yes, for the BFL generator and R2. R2 calls take no signal, so plain `tryPromise` is enough there.

---

## 2. Errors

### 2.1 `Schema.TaggedError` everywhere, yielded directly

**Rationale.** All five large v4 codebases studied use it: opencode, t3code, beep, huly-mcp and Mattrax.

- Errors are schema-serialisable, so they cross RPC and MCP as-is.
- They are yieldable: write `return yield* new X(...)` and never `Effect.fail(new X)`.
- `return yield*` makes the terminal failure explicit to TypeScript (beep "Code Laws").

```ts
export class DraftNotFound extends Schema.TaggedError<DraftNotFound>()('DraftNotFound', {
  draftId: DraftId,
}) {}

export class StorageFailure extends Schema.TaggedError<StorageFailure>()('StorageFailure', {
  ...FAILURE_FIELDS,
  operation: Schema.String,
}) {}
```

- Keep a foreign error as the failure's `cause` (Niser's warning is "don't swallow the cause"). The sources use a `cause: Schema.Defect()` field; the Studio spreads `FAILURE_FIELDS` instead, whose `cause` stays on the server (`house/no-encoded-failure-cause`, which also reports a string or template-literal `cause` in `X.make({…})` or `new X({…})`).
- **Edge gotcha (cloudstash v4 migration).** `Effect.runPromise` rejects with the typed error itself, and its `message` is empty.
  - Add `override get message()` on errors that can reach a Worker or HTTP boundary (huly-mcp, t3code).
  - Alternatively, map every error to a response before running.
- **Fit for Studio?** Yes. Studio's errors are `Schema.TaggedError` classes in `*-failures.ts` modules, as `docs/conventions.md` requires.

### 2.2 Recover with `catchTag` / `catchTags`; reserve `catchCause` for edges

**Rationale.**

- Discriminate by `_tag`. Use `Effect.catchReason` ✅ for nested `reason` unions such as `HttpClientError.reason` or `SocketError.reason`.
- Use `Effect.catch` only when one handler deliberately covers the whole channel.
- Never use `instanceof`, and never write a generic `toXError(unknown)` helper (Barake RULES.md).
- Add a log or span before any catch-all or retry, so failures are not silently dropped. 14.ai calls the risk "happy path bias"; Niser gives the same advice.

**Fit for Studio?** Yes. It pairs with Studio's `Match.exhaustive` rule.

### 2.3 Map errors at the transport layer, in one place

**Rationale.** The domain error union is mapped once per transport.

- **HTTP.** Use the `{ httpApiStatus: 404 }` annotation on errors served by `effect/http-api` (opencode `packages/protocol/src/errors.ts`).
- **MCP.** A `Set` of `_tag` values maps to `InvalidParams`; everything else maps to `InternalError` (huly-mcp `src/mcp/error-mapping.ts`).
- **Unexpected failures.** Log the details with a reference id and return only `{ ref }` to the client (opencode `server/src/handlers/session-error.ts`):

```ts
const hideUnexpected = Effect.fn('Http.hideUnexpected')(function* (cause: Cause.Cause<unknown>) {
  const reference = yield* ids.next;
  yield* Effect.logError('unexpected failure', cause).pipe(Effect.annotateLogs({ reference }));
  return yield* HttpServerResponse.json({ reference }, { status: 500 });
});
```

`HttpServerResponse.json` returns an `Effect` that can fail with `HttpBodyError` ✅.

**Fit for Studio?** Yes. Studio has `http/defect-reporting.ts`, and `effect/ai` maps MCP failures (`mcp/attachment-diagnostics.ts` adds the attachment codes); follow this rule there. Each RPC should declare one client-safe error union (beep pattern).

### 2.4 Defects are bugs, not control flow

**Rationale.**

- Configuration or invariant failures at startup can `orDie` (effect-solutions).
- Barake's stricter house rule bans `orDie`. Instead, use `Effect.die` in explicit `catchTag` branches, so the reason for the defect is visible.
- Handle defects once, at the edge, with `Effect.catchCause` / `catchDefect` ✅.

**Fit for Studio?** Yes. `docs/conventions.md` already restricts defects to foreign-API boundaries.

---

## 3. Schema and domain modelling

### 3.1 Brand nearly every primitive, with checks

**Rationale.** effect-solutions brands IDs, emails, slugs and counts, not only IDs. In opencode and beep, the brand carries its own validation and constructor.

```ts
export const DraftId = Schema.String.check(Schema.isStartingWith('drf_')).pipe(Schema.brand('DraftId'));

export const PromptText = Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(2000)).pipe(Schema.brand('PromptText'));
```

- opencode attaches `statics(schema => ({ create: () => schema.make('ses_' + ...) }))` for id creation ⚠️. `statics` is a house helper, not Effect.

**Fit for Studio?** Yes, for ids, prompt text and storage keys in `#src/shared/model/identifiers.ts` and the owning slice's `model/`.

### 3.2 Records, variants and tagged unions

**Rationale.**

- Use `Schema.Class` for records with behaviour.
- For variants, use `Schema.TaggedStruct` / `TaggedClass` combined with `Schema.Union([...])`. Pipe through `Schema.toTaggedUnion('_tag')` ✅ to get `match`, `guards` and `cases` helpers (beep).
- Use `Schema.Literals([...])` for enums.
- Use `Schema.OptionFromNullOr` + `withConstructorDefault` for optional entity fields (beep).

```ts
export const GenerationState = Schema.Union([Queued, Running, Succeeded, Failed]).pipe(Schema.toTaggedUnion('_tag'));
```

**Fit for Studio?** Yes. A `toTaggedUnion` match removes hand-written `switch` helpers.

### 3.3 Decode once at every boundary; JSON only through Schema

**Rationale.** All codebases and guides agree:

- Decode wire payloads, stored JSON, env strings and MCP tool input once, where they enter. Use `Schema.decodeUnknownEffect` inside effects ✅.
- Use `Schema.fromJsonString(S)` / `Schema.UnknownFromJsonString` ✅. Never use `JSON.parse` / `stringify` (opencode, Barake, huly-mcp).
- Derive types with `typeof S.Type`; never write a parallel interface (huly-mcp).

**Fit for Studio?** Yes. This is already a Studio rule.

### 3.4 Schema-derived JSON Schema for tool contracts

**Rationale.** huly-mcp builds MCP `inputSchema` from the same Schema it decodes with:
`JsonSchema.toDocumentDraft07(Schema.toJsonSchemaDocument(schema, { onExcessProperty: 'error' }))`. `toJsonSchemaDocument` ✅; the `JsonSchema` conversion function name is ⚠️.

**Fit for Studio?** Yes: `app/mcp/tool-definitions.ts` passes each tool's input schema, owned by its feature's `model/`, as its `Tool.make` parameters, which `effect/ai` publishes and decodes.

---

## 4. Workers runtime and bindings

The community is split between two runtime strategies. Know both before choosing.

- **Isolate-cached** (build at module scope once)
  - Who: Effect 4.1 `HttpRouter.toWebHandler` JSDoc ✅, surveybeat research, alchemy, effect-cf `makeFetchHandler`
  - Pro: Cold-start cost paid once; matches official guidance
  - Con: Nothing request-bound (I/O objects, `ctx`, request) may live in the cached graph; cached finalizers never run
- **Per-event build**
  - Who: peterpme `effect-v4` skill, bunli, liminal, Mattrax (Cloudflare path), effect-cf `Worker.make`
  - Pro: No cross-request leakage; per-request finalizers run
  - Con: Rebuild cost (~40 µs for six cheap layers, per peterpme); must `dispose` or use `Effect.provide` (Mattrax leaks finalizers without it)

The two camps agree on these rules:

1. **Never share I/O objects across requests.** workerd throws "Cannot perform I/O on behalf of a different request".
2. **Never start I/O at global scope.** For example, an OTLP `FetchHttpClient` at global scope fails with "Disallowed operation called within global scope" (cloudstash).
3. **Never rely on long-lived daemon fibers between requests** (effect#9025). Use Queues, Workflows or Durable Object alarms instead.
4. **Pin a cold build** that concurrent requests await with `ctx.waitUntil`. workerd drops continuations whose originating request has ended (alchemy `Workers/Worker.ts`).
5. **Never destructure `ctx.waitUntil`.** It throws "Illegal invocation" (peterpme).

### 4.1 Recommended wiring for Studio: cached router plus request-scoped context

The official 4.1 doc ✅ says: build `toWebHandler` at module scope, keep layer construction free of request-time I/O, and provide `MixedScheduler('sync')` for shared fibers. Anything per request is passed as the handler's `context` argument. It is required whenever `ReqR` is not `never` ✅.

```ts
const SyncScheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler('sync'));

const ApiLive = Layer.mergeAll(RpcLive, McpLive, AssetRoutes).pipe(Layer.provide(HttpServer.layerServices), Layer.provideMerge(SyncScheduler));

const api = HttpRouter.toWebHandler(ApiLive, { disableLogger: true });

export default {
  fetch: (request: Request, env: Environment, executionContext: ExecutionContext) => {
    const requestContext = Context.make(WorkerEnv, env).pipe(Context.add(WorkerContext, executionContext));
    return api.handler(request, requestContext);
  },
};
```

- **Bindings.** Keep `R2Bucket` handles and per-user storage out of the cached layer. Construct them from the request context inside handlers.
- **User scoping.** Provide user-scoped services per request, either through the context or with `Effect.provide(UserLayer(userId), { local: true })`.
- **Status.** This is ⚠️ unverified end-to-end on 4.1.4. Whether the cached router leaks `Layer.CurrentMemoMap` into request-time `Effect.provide` calls was not verified.
- **Defensive variant.** If in doubt, copy alchemy: `Layer.buildWithMemoMap(...)` then `Effect.map(Context.omit(Layer.CurrentMemoMap))` ✅. Both exports exist.

**Fit for Studio?** Yes, adopted. `src/app/worker.ts` builds `applicationLayer` once per isolate with one shared `MemoMap` (a `ManagedRuntime` shares that memo map with the one `HttpRouter.toWebHandler` that serves every route), and each request provides only a `Context` holding `UserData` and `SchemaMigrations` bound to that request's D1 and R2 bindings. The rule "no request-bound values in module-scope layers" holds: bindings and identity enter through the per-request context, never through the cached layer. User-scoped use cases are marked `@effect-leakable-service` because their methods intentionally require the user's repositories.

### 4.2 One `Context.Service` per binding, built by a validated layer

**Rationale.** effect-cf (`R2.ts`, `Binding.ts`), liminal (`R2.ts`) and Mattrax (`packages/enterprise-core/src/r2.ts`) follow the same rules:

- Never pass the raw `env` deep into the code.
- Each binding becomes one service whose methods are `Effect.tryPromise` wrappers with tagged errors (`R2NotFound`, `R2Failure`).
- A missing or wrong binding fails with a typed error (effect-cf's `BindingNotFoundError` / `BindingValidationError`); it does not crash later.

```ts
interface AssetReader {
  readonly read: (key: StorageKey) => Effect.Effect<Option.Option<Uint8Array>, StorageFailure>;
}

export class AssetBucket extends Context.Service<AssetBucket, AssetReader>()('studio/shared/AssetBucket') {}

export const layerFromBucket = (bucket: R2Bucket) => {
  return Layer.succeed(AssetBucket, AssetBucket.of({ read: makeRead(bucket) }));
};
```

**Fit for Studio?** Yes. This is `#src/shared/api/object-bucket.ts` + `r2-*.ts`. Keep the Workers-type import confined to the outbound role, as the lint rule already does.

### 4.3 env → config: decode strings once, keep secrets `Redacted`

**Rationale.**

- **ConfigProvider over `env`** (alchemy, liminal): `ConfigProvider.layer(ConfigProvider.fromUnknown(env))` ✅. effect-cf uses `ConfigProvider.fromEnvRecord` ✅ over the string, number and boolean entries only, skipping object bindings. Then `Config.redacted('CREDENTIAL_ENCRYPTION_KEY')` reads the secret.
- **peterpme's skill** forbids `Config` for Worker settings and passes explicit, Schema-decoded values instead. Its argument is that config is static per deploy and explicit values are simpler.
- **Mattrax** decodes `env` with Schema once, from `import { env } from 'cloudflare:workers'`.

**Fit for Studio?** Use `ConfigProvider.fromUnknown(env)` + `Config.redacted` for the encryption key. It keeps `Redacted` end-to-end and lets tests use `ConfigProvider.layer(ConfigProvider.fromUnknown({...}))` instead of hand-built `Environment` objects.

### 4.4 `waitUntil` as a service

**Rationale.** effect-cf `WorkerContext.waitUntil(effect)` and alchemy `EventLifetime.runInBackground` work the same way:

- Run the effect as `Effect.runPromiseWith(context)(Effect.scoped(effect))` ✅, register the promise with `ctx.waitUntil`, and log failures.
- Never use request-scoped resources inside it. The response scope may already be closed (effect#10364, open).

**Fit for Studio?** Yes, if Studio adds background work such as preview rendering after a response or analytics.

### 4.5 Client abort → interruption, streaming keeps the scope

**Rationale.**

- **Abort.** alchemy and effect-cf map `request.signal` abort to fiber interruption, and keep the event alive with `waitUntil` until finalizers finish. On Workers, `request.signal` fires on a client disconnect only from `compatibility_date` 2026-11-17, or earlier with the `enable_request_signal` compatibility flag (Cloudflare docs, Workers "Request" API and the changelog "Request.signal will be enabled by default in Workers on November 17"). Studio keeps the event alive the same way: `serveRequests` in `projects/studio/apps/site/src/app/worker.ts` passes a promise to `ExecutionContext.waitUntil`, which `reportRequestEnd` (`src/app/http/request-end.ts`, a global middleware finalizer on the request scope) settles through `RequestEnd` once the scope has closed, after the interrupted handler fibers finish their uninterruptible writes. Studio's `WORKER` in `projects/studio/apps/site/vite.config.ts` keeps `compatibility_date` 2026-11-01 and sets `compatibility_flags: ['enable_request_signal']`, which enables only this behaviour without the date's other runtime defaults, so a disconnect interrupts the request's fiber (the test Worker in `projects/studio/apps/site/tests/helpers/local-d1.ts` only opens D1 through `getPlatformProxy`, serves no request and declares no flag; the disconnect tests run in Node with their own `AbortController`). A write must not be cut half done: `POST /admin/migrate`, which is one write, is registered `writes: true` (`uninterruptible: true` of `HttpRouter.route`, in `studio-route.ts`); the facade operations that call no provider and download nothing run through `committed` (`Effect.uninterruptible`, in `studio-service.ts`); an operation that calls the provider or downloads first wraps only its write step (the connection's key save, an attached image's store and placement, a polled generation's saved progress, a downloaded result's store with its record) (#258).
- **Streaming.** For streamed bodies, `HttpEffect.scopeTransferToStream(response)` keeps the scope open while the body is sent, which `toWebHandlerWith` already does for every stream body it sends; calling it by hand is banned (`house/no-manual-scope-transfer`).

**Fit for Studio?** Nice-to-have. In 4.1.6 `toWebHandlerWith` applies `scopeTransferToStream` to every `Stream` body it sends (not to HEAD responses or a 204, 205 or 304) automatically, so nothing is needed there. `Raw` bodies (the Site's `raw(ReadableStream)` image downloads) close the scope at hand-off and need nothing either; the Site's snapshot downloads are `Stream` bodies fed by a scope-bound provider response, whose scope the handler transfers automatically, and a handler that transfers it by hand leaves it open on a `HEAD`, whose body is never started (`house/no-manual-scope-transfer`).

### 4.6 Durable Objects (if Studio adds them)

- The DO owns one `ManagedRuntime` built in its constructor, which lives as long as the object (liminal `ActorRuntime.ts`, jpowersdev guide).
- All entry methods call `this.runtime.runPromise(effect.pipe(Effect.onError(Effect.logError)))`.
- `effect/rpc` over a WebSocket in a DO: `RpcServer.makeProtocolWithHttpEffectWebsocket` ✅ + `RpcServer.make(group)` + `Effect.forkScoped`.

**Fit for Studio?** Not now. Generation status polling could later become a DO + WebSocket RPC stream.

---

## 5. HTTP, RPC and MCP

### 5.1 Contract module: `Rpc.make` + `RpcGroup.make`, one error union per RPC

**Rationale.** t3code (`packages/contracts/src/rpc.ts`) and beep (`*.rpc.ts`) put contracts in a module that imports only Schema. The server and browser both import it.

- Use `stream: true` for subscriptions.
- Use `RpcMiddleware.Service` ✅ for cross-cutting auth, attached with `.middleware(...)`.

```ts
export const LoadDraft = Rpc.make('LoadDraft', { error: DraftError, payload: { draftId: DraftId }, success: DraftView });

export const StudioRpcs = RpcGroup.make(LoadDraft, SaveDraft, WatchGeneration).middleware(UserScope);
```

**Fit for Studio?** Yes. The contract belongs in a domain or kernel module so both `app/http` and `ui` can import it within the hexagonal rules.

### 5.2 Handlers: `group.toLayer(Effect.gen(...))` + `group.of({...})`, handlers only delegate

**Rationale.** In beep `*.layer.ts` and t3code `ws.ts`, handlers are thin. They map payloads to use-case calls and errors to the contract union, and nothing else (opencode AGENTS.md).

```ts
export const StudioRpcHandlers = StudioRpcs.toLayer(
  Effect.gen(function* () {
    const drafts = yield* Drafts;
    return StudioRpcs.of({ LoadDraft: ({ draftId }) => drafts.load(draftId), ... });
  }),
);
```

`RpcGroup#toLayer` and `RpcGroup#of` ✅.

- **Serving over HTTP:** `RpcServer.layerHttp({ group, path: '/rpc', protocol: 'http' })` ✅ + `RpcSerialization.layerNdjson` (or `layerJson`) ✅.
- **Serving over WebSocket:** `RpcServer.makeProtocolWithHttpEffectWebsocket` ✅ (t3code).

**Fit for Studio?** Yes. On Workers, use the HTTP protocol; WebSockets need a DO for statefulness.

### 5.3 Instrument RPC with group middleware, not inside handlers

**Rationale.** t3code's `RpcInstrumentation.ts` wraps every RPC in an `RpcMiddleware` that records metrics and spans. Handlers only call `Effect.annotateCurrentSpan` ✅ for domain attributes.

**Fit for Studio?** Later, if RPC tracing is needed. `RpcServer` already creates spans per call (`spanPrefix`).

### 5.4 HTTP client hygiene

**Rationale.** effect-solutions ch. 11, Barake and dfx share these rules:

- Decode bodies with `HttpClientResponse.schemaBodyJson(S)` ✅ (re-exported from `HttpIncomingMessage`).
- Gate status with `HttpClient.filterStatusOk` ✅ or `HttpClientResponse.matchStatus` ✅ (`house/prefer-match-status` reports a hand-written `.status` comparison in a module that imports `HttpClient` or `HttpClientResponse`).
- Use `HttpClient.retryTransient({ schedule, times })` ✅ for idempotent calls, and for a paid API whose own SDKs retry the same failures (`official-platform.md`).
- For rate limits, read `retry-after` and `Effect.sleep` before re-executing (dfx `DiscordREST.ts`).
- The resilience recipe is: per-attempt timeout → retry with backoff → overall timeout.

```ts
const BACKOFF = Schedule.max([Schedule.exponential(Duration.millis(200)), Schedule.recurs(4)]);

const fetchJob = Effect.fn('Generator.fetchJob')(function* (jobId: JobId) {
  const response = yield* client.get(jobUrl(jobId)).pipe(Effect.timeout(Duration.seconds(10)), Effect.retry(BACKOFF));
  return yield* HttpClientResponse.schemaBodyJson(JobStatus)(response);
});
```

**Fit for Studio?** Yes, for `features/generations/api/bfl-generator.ts`. Polling the BFL job status should be `Effect.repeat` with a `Schedule`, not a loop.

### 5.5 MCP: Schema-first tools; prefer `Tool`/`Toolkit` + `McpServer.toolkit`, hand-roll only when needed

**Rationale.**

- **huly-mcp** (the largest v4 MCP server) uses `McpServer.addTool` imperatively with a Schema-derived `inputSchema`. Tool descriptions are written for LLM readers, and errors are mapped to MCP codes centrally. It patches `effect` to add unknown-tool handling, which is a sign of the limits of the imperative API.
- **The official declarative path** is `Tool.make` + `Toolkit.make` + `McpServer.toolkit` / `registerToolkit` ✅, plus `McpServer.layerHttp` ✅. It derives JSON Schema and decoding from the same Schema.

**Fit for Studio?** Adopted: `app/mcp/mcp-server.ts` registers a `Toolkit` with `McpServer.toolkit` on `McpServer.layerHttpRequestScoped`, and `Tool.Meta` carries the `openai/*` fields ChatGPT Sites needs and `ui.resourceUri`, the URI of the widget resource that shows the tool's result (`TOOL_WIDGET_META` of `app/mcp/widget-meta.ts`). Tools whose results hold more than JSON use the server's `addTool` (`app/mcp/content-tool.ts`).

---

## 6. Client data with atoms and reactivity

### 6.1 `AtomRpc.Service` as the client, `query` for reads, `mutation` / `Reactivity.mutation` for writes

**Rationale.** beep (`ProviderInstance.service.ts` / `.atoms.ts`) is the only codebase studied that shows the full `effect/reactivity` RPC loop. Barake's chat example covers streaming.

```ts
export class StudioClient extends AtomRpc.Service<StudioClient>()('StudioClient', {
  group: StudioRpcs,
  protocol: RpcClient.layerProtocolHttp({ url: '/rpc' }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])),
}) {}

const DRAFTS_KEY = 'drafts';

export const draftAtom = Atom.family((draftId: DraftId) => {
  return StudioClient.query('LoadDraft', { draftId }, { reactivityKeys: [DRAFTS_KEY, draftId] });
});

export const saveDraftAtom = StudioClient.mutation('SaveDraft');
```

- Call the mutation with `{ payload, reactivityKeys: [DRAFTS_KEY] }`. The keys are invalidated only on success ✅ (`Reactivity.mutation` docs).
- **Composite actions:** `StudioClient.runtime.fn<Arg>()(Effect.fn(function* (arg) { const studioClient = yield* StudioClient; return yield* Reactivity.mutation(studioClient('SaveDraft', arg), [DRAFTS_KEY]); }))` (beep).
- **Query options:** `timeToLive` and `serializationKey` ✅ (for hydration).
- **Status:** `AtomRpc.Service` options, `query` and `mutation` ✅. The exact `RpcClient.layerProtocolHttp` options ⚠️.

**Fit for Studio?** Not in use: the Studio's client data is Effect UI's `Query.Service` reads and `Command.Service` writes over the same `RpcClient` (`StudioRpcClient` in `projects/studio/apps/site/src/shared/client/rpc/studio-rpc-client.ts`). A query names its `Query.Tag`s and a command invalidates its own (`query-tags.ts`), which is the part of this loop the reactivity keys play here.

### 6.2 Derived atoms, equality and lifetime

- Derive with `Atom.map`. Add `Atom.withEquality(Equal.equals)` so structurally equal results do not re-render (t3code `state/vcs.ts`).
- Use `Atom.family` for keyed atoms. Use `Atom.keepAlive` only for app-lifetime state; the default is dispose-on-unsubscribe.
- Render `AsyncResult` exhaustively with `AsyncResult.match(result, { onInitial, onFailure, onSuccess })` ✅ (beep `App.tsx`). Use `AsyncResult.builder` ✅ for richer cases (waiting, interrupted).
- Use a single `Atom.runtime(layer)` per app, so all atoms share one MemoMap (Barake).

**Fit for Studio?** Not in use: the Studio's browser state is Effect UI Models and queries, not atoms. What this section asks of a registry, one per page and released as the page goes, the Studio gets from the app fiber: `watchPageLifecycle` (`projects/studio/apps/site/src/app/ui/page-lifecycle.ts`) interrupts it on `pagehide`, which releases the hydrated root and everything its scope holds.

### 6.3 Streaming RPC into atoms

**Rationale.** Barake's `effect-atom-chat` streams results into the UI. A `stream: true` RPC queried through `AtomRpc` yields an `Atom.Writable<PullResult>` ✅ that pulls chunks progressively.

**Fit for Studio?** Not in use: generation progress streams through Effect UI's `Query.StreamService` over a streamed RPC instead (`GroupProgress`, `GenerationProgress` in `projects/studio/apps/site/src/features/generations/client/progress-queries.ts`).

---

## 7. Testing

### 7.1 `@effect/vitest`: `it.effect` by default, `it.layer` only for expensive shared setup

**Rationale.** effect-solutions and t3code `WorkspacePaths.test.ts`:

- `it.effect` gives each test a fresh `TestClock`.
- `it.layer(layer)('suite', (it) => ...)` shares one built layer across tests, so state leaks. Reserve it for read-only or expensive dependencies.
- Prefer `Effect.provide(freshLayer)` per test.

```ts
it.effect('reuses the stored result', () => {
  return Effect.gen(function* () {
    const results = yield* Results;
    ...
  }).pipe(Effect.provide(ResultsTestLayer));
});
```

**Fit for Studio?** Yes. This is already the convention. Put shared test layers in `tests/helpers/`.

### 7.2 Never synchronise on wall-clock time

**Rationale.** Barake RULES.md and beep `.patterns/testing-patterns.md`:

- No `it.live` + `sleep` in a node or `TestHost` test, where the work under test runs on Effect's clock: drive it with `TestClock` under `it.effect`.
- A browser suite on a real host (`BROWSER_SUITES` of `projects/studio/packages/ui/vite.config.ts`) waits for the browser itself (its frames, transitions and pointer events), which no `TestClock` advances: it runs under `it.live` and polls the DOM with `settled(description, shows)` of `@microeinhundert/test-kit/features/views/lib/component-views.ts`, which fails by itself with `SettledTimedOut` naming the description when the page never shows it.
- Fork the timed work, call `TestClock.adjust` ✅, then `Fiber.join`.
- Rendezvous on `Deferred`, `Latch` or `Queue`.

```ts
const fiber = yield * Effect.forkChild(pollUntilDone(jobId));
yield * TestClock.adjust(Duration.seconds(30));
const status = yield * Fiber.join(fiber);
```

**Fit for Studio?** Yes, for generation polling and preview-expiry tests.

### 7.3 Exercise the real composition; replace only true external edges

**Rationale.**

- Build the production `studioLayer` and swap only R2, BFL and the clock with `Layer.succeed` test doubles (Barake; effect-solutions; cloudstash bans module mocks).
- opencode blocks the network in tests by providing a refusing `FetchHttpClient.Fetch` ✅ (`packages/core/test/lib/effect.ts`), so accidental real HTTP fails loudly.
- For RPC, use `RpcTest.makeClient(group)` ✅ against the handler layer. It needs no HTTP.
- For Workers bindings, effect-cf's `Vitest.layer` takes `WorkerEnvironment` from `cloudflare:test`. Studio cannot use vitest-pool-workers (Vitest 5 vs pool support) and has its in-memory R2 stand-in instead.

**Fit for Studio?** Yes. Add the no-network `FetchHttpClient.Fetch` guard to the shared test helper.

---

## 8. Observability

### 8.1 `Effect.fn('Service.operation')` on every reusable operation; `fnUntraced` for hot inner work

**Rationale.** effect-solutions and t3code's services doc:

- Named `Effect.fn` gives a span plus a call-site stack.
- Use `Effect.fnUntraced` ✅ for per-chunk or inline handlers.
- The second argument of `Effect.fn` takes pipeable cross-cutting concerns: `Effect.fn('X.y')(function* () {...}, Effect.timeout(Duration.seconds(5)))` ⚠️ (check the overload).

**Workers cost.** `Effect.fn` captures stack traces, which costs startup CPU (effect#8038). The mitigation in the surveybeat research is `Error.stackTraceLimit = 0` in production builds ⚠️.

**Fit for Studio?** Yes, already the convention. Watch the Worker CPU time.

### 8.2 Structured logs, annotated; spans at I/O boundaries

**Rationale.**

- `Effect.log*` + `Effect.annotateLogs({...})` ✅. Never `console`.
- On Workers, `Logger.layer([Logger.consoleStructured])` ✅ (or `consoleJson`) makes Workers Logs index the fields (peterpme).
- Set the level through `References.MinimumLogLevel` ✅, e.g. from `env.DEBUG` (alchemy).
- Niser: put `withSpan` inside `Effect.result` so the span records the failure. Use `Clock`, not `Date.now()`.

**Fit for Studio?** Yes. Add one logger layer at the composition root.

### 8.3 Tracing export on Workers is hard; do it per event or not at all

**Rationale.**

- **Not exported by default.** Effect spans are not exported to Cloudflare traces (peterpme, cloudstash DELTA-028).
- **Global-scope OTLP breaks.** An OTLP exporter built at global scope breaks the Worker (cloudstash).
- **Working approaches:**
  - effect-cf `CloudflareOtlp.layerWorker` flushes through `ctx.waitUntil`, capped at 2 s.
  - effect-cf `CloudflareTracer.layer` maps Effect spans into Cloudflare's native trace view. It must be in the per-event layer.
  - liminal proxies `/otel/v1/*` from the browser through the Worker.
- **Node apps** (opencode) use `OtlpLogger.make` ✅ from `effect/observability`, plus `@effect/opentelemetry` `NodeSdk`.

**Fit for Studio?** Defer. Structured logs in Workers Logs are enough for now. If needed later, use OTLP per request through `waitUntil`.

---

## 9. Code style and readability

These rules are codified in community repos and agree with Studio's existing rules.

- **`Effect.gen` vs `pipe`.** Use `Effect.gen` for dependent steps and a short `pipe` suffix for instrumentation (timeout, retry, `withSpan`). This is effect-solutions and Barake; Studio says the same.
- **No `yield* Effect.sync(...)` inside generators.** Run synchronous code directly; use `Effect.suspend` for thunks returning Effects (Barake).
- **No suspend around a lazy constructor.** A thunk that only returns `Effect.sync`, `Effect.try`, `Effect.tryPromise`, `Effect.promise` or `Effect.gen` given only functions (or `{ try, catch }` of functions), with no `.pipe(…)`, needs no `Effect.suspend`: those already defer their functions. They defer nothing else, and a pipe's steps are evaluated when the effect is built, so keep the suspend around a pipe: a recursion guard (`.pipe(Effect.andThen(loop))`), a fresh resource per run (`.pipe(Effect.provideService(Registry, freshRegistry()))`) or a local function as a step all need it. `house/no-redundant-suspend` reports only the case without a pipe.
- **No Effect-returning sync helpers** (opencode).
- **Namespace imports from leaf paths** (t3code, beep): `import * as RpcGroup from 'effect/rpc/RpcGroup'`.
  - This keeps bundles small; esbuild doesn't tree-shake barrels well (surveybeat measured 2–7× larger bundles).
  - Studio imports from `effect` and `effect/http` barrels today. Measure the bundle before changing anything.
- **Durations.** Use `Duration.Input` at API inputs, converted once. Wire or persisted values are numbers with the unit in the name (`timeoutMillis`) (Barake).
- **Fork with an explicit owner.** Use `forkChild` / `forkScoped`; use `forkDetach` only with documented lifetime ownership (Barake).
- **Lint Effect anti-patterns mechanically.**
  - opencode bans `Effect.catch`+`fail`, `flatMap`+`suspend` and identity pipes with ast-grep.
  - Studio's house Effect rules (`house/no-manual-tag-comparison`, `house/prefer-effect-match`, ...) and the `@effect/tsgo` diagnostics (used by huly-mcp, t3code and alchemy with `--strict`) cover the same ground.
  - Consider adding `@effect/tsgo` if it is compatible with TypeScript 7.
- **Agent-facing rule docs work.** opencode `.opencode/skills/effect/SKILL.md`, t3code `docs/internals/effect-services.md` and beep `.patterns/*` all keep a short, enforced pattern doc. Keep them current: opencode's still says `TaggedErrorClass`.
