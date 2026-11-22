---
name: effect
description: Playbook for writing, reviewing or refactoring Studio code that uses Effect 4.1.5 (effect, effect/http, effect/rpc, effect/reactivity, effect/ai, effect/crypto, effect/encoding, effect/sql, @effect/sql-d1, @effect/vitest) on Cloudflare Workers.
---

# Effect 4 playbook (Studio)

Installed version: `effect@4.1.5` (with `effect/sql`), `@effect/sql-d1@4.1.5`, `@effect/vitest@4.1.5`, `@effect/platform-node@4.1.5` and `@effect/sql-sqlite-node@4.1.5` (tooling and tests only). The playbook covers the Site and every workspace package that uses Effect; a path without a package prefix (`src/…`, `tests/…`, `scripts/…`, `tooling/…`, `CONVENTIONS.md`) is the Site's, under `apps/site/`, and `node_modules/` is the repository root's. Every API name in this skill is an export of `node_modules/effect` 4.1.5; anything not checked is marked _(unverified)_. A note "verified in 4.1.4" names the version its behaviour was probed on.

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
- Pure fallible logic uses `Result` (v4's `Either`); effects lift it with `Effect.fromResult`.
- Resources live in a `Scope`; layers and `Effect.acquireRelease` close them in reverse order.

## How Studio uses Effect

- **Services**: classes extending `Context.Service`, where the id is the package name, the module path and the class name (`'@studio/site/features/generations/lib/generation-access/GenerationAccess'`; effect-tsgo's `deterministic-keys` drops the class name when the file is named after it, as in `'@studio/site/app/views/viewer'`). One definition pattern, enforced by `studio/consistent-service-definition`: a service its module implements passes its `make` and infers its shape from it (`Context.Service<Self>()(id, { make })`, which also exposes `Self.make`); a port, a request value or a pure service names its shape with an interface (`Context.Service<Self, Port>()(id)`). A static layer is `layerNoDeps` while it still requires other services and `layer` once it requires none (`static readonly layerNoDeps = Layer.effect(this, this.make)`). The operations of a service are `(typeof Self)['Service']`, never `ReturnType`/`Effect.Success` of its `make`. Ports live in `*/model/`, one per file named after it (`generation-repository.ts`), adapters in `*/api/`, use cases in `features/*/lib/`. A service value written as an object literal is wrapped in `Self.of({ … })`. Example: `src/features/generations/lib/generation-access.ts`.
- **Composition root**: `src/app/studio-layer.ts` stacks the use-case layers with `Layer.provideMerge` / `Layer.provide`; `src/app/application-layer.ts` provides the adapters (each adapter class carries its own static layer) and the domain event buses to the Studio facade privately with `Layer.provide`, and exposes only the credential crypto and the platform services (`src/app/platform-layer.ts`) with `Layer.provideMerge`. `src/app/worker.ts` builds the application layer once per isolate and gives each request only a `Context` with its configuration, `UserData` and `SchemaMigrations` (the user's repositories over the request's D1 and R2 bindings); see ARCHITECTURE.md "Effect runtime". Tests replace platform services or adapters by passing a layer to `applicationLayer`/`createApplication`, which is merged after the defaults at every level: `Context.mergeAll` lets the later service of a key win, and the memo map builds the shared layer once. `Layer` is contravariant in its output, so a `Layer.Layer<never>` parameter accepts any requirement-free layer.
- **Errors**: tagged error classes in `errors` modules (`#src/shared/model/studio-failures.ts`, `bfl-errors.ts`, `attachment-errors.ts`; their shared `FAILURE_FIELDS` in `failure-fields.ts`). They are `Schema.TaggedError` classes (schema-backed, serialisable over RPC), unions of them are `Schema.Union`s such as `StudioFailureSchema`. `FAILURE_FIELDS.cause` is server-only: it never encodes, because `Schema.Defect()` would send the name and message of a wrapped foreign error to the client (`excludeCause` only drops the nested `Error.cause`). Wrapper errors carry a typed `reason` union; reasons are read for diagnostics (`attachment-diagnostics.ts`), and `Effect.catchReason(s)` is the handler to use when one needs recovery.
- **Pure domain logic**: `require*` functions return `Result`, combined with `Result.gen`, lifted with `domain(() => …)` from `#src/shared/lib/domain-effect.ts`.
- **Foreign promises**: `io(() => …)` wraps `Effect.tryPromise` and classifies rejections as Studio failures; an operation that can observe cancellation takes the `AbortSignal` `tryPromise` passes it (`opened-image.ts`). `Effect.promise` is only for a Promise that cannot reject.
- **HTTP**: `effect/http` (`HttpClientRequest.schemaBodyJson` and `HttpIncomingMessage.schemaBodyJson` in the BFL adapter, `HttpServerResponse.*`, `HttpServerResponse.toWeb`). Remix actions run their programs on the isolate's `ManagedRuntime` through the request's `EffectBoundary` (`runtime.runPromise(program.pipe(Effect.provideContext(requestContext)), { signal })` in `src/app/request-boundary.ts`); MCP and RPC run on `HttpRouter.toWebHandler` sharing its memo map. A foreign Promise or stream callback inside a request runs on the calling fiber's services (`Effect.runPromiseWith(services)`, `Stream.toReadableStreamWith(stream, services)`), never through a bare `Effect.runPromise`.
- **Crypto/encoding**: `Aead`, `SecureRandom`, `Digest` (`effect/crypto`; the operator endpoints compare SHA-256 digests of migration tokens with `Mac.timingSafeEqual`, since it returns early on unequal lengths; group requests derive their member request IDs from a SHA-256 digest, `group-submission.ts`), `Hex` (`effect/encoding`), `Schema.Uint8ArrayFromBase64` for base64 bytes.
- **Configuration**: `Config` against a per-request `ConfigProvider.fromUnknown(env)` in the request context (`#src/shared/lib/credential-encryption-key.ts`, `src/app/worker.ts`); secrets as `Schema.Redacted`.
- **Observability**: JSON `Logger` layer, `Effect.annotateLogs` on routes and pages, `ErrorReporter` for defects (`src/app/http/defect-reporting.ts`), `Metric` counters/timers for tools and provider calls, each finished call also logged as `studio_tool_call` / `studio_provider_call` with outcome and `durationMs` (`#src/shared/lib/call-metrics.ts`; the provider ports are wrapped by `measuredGenerator` and `measuredKeyVerifier` in their slices' `lib/`).
- **Domain events**: one `EventBus` port per slice (`ConnectionEvents`, `GenerationEvents`, each with its own `Schema.TaggedUnion` in the slice's `model/`; the contract is `#src/shared/model/domain-events.ts`) on an unbounded `PubSub`; subscribers take a scoped `PubSub.subscribe` (the application has none; the domain event test reads its subscription with `PubSub.takeAll`, and a streaming subscriber would use `Stream.fromSubscription`). The application's buses log each event when it is published, in the publishing request (`loggedDomainEvents` in `#src/shared/lib/domain-event-bus.ts`); no subscriber fiber runs with the runtime.
- **Tests**: `@effect/vitest` (`it.effect`, `layer`), `@effect/vitest/utils` assertions, `TestClock` from `effect/testing`.
- **Node.js entry points** (tooling only; `@studio/browser-tests`, `@studio/claude-hooks`, `@studio/sites-checkout`, and the Site's `scripts/studio-db.ts`, which keeps its subcommands in that one file and its operator requests in `scripts/database/`): one `src/cli.ts` per package runs an `effect/cli` `Command` tree with `NodeRuntime.runMain(Effect.provide(Command.run(command, { version }), layer))` (`NodeServices.layer`, or the package's application layer over it in `apps/browser-tests/src/cli.ts`); subcommands live in `src/commands/`. A failure a person or agent should read exposes `[CliError.userMessage]`, so `Command.run` prints it once with the CLI formatter and fails with the same tag (`CommandRefused` in `packages/claude-hooks/src/hook-failures.ts`, `ToolFailed` in `apps/browser-tests/src/tools/tool-failed.ts`, `OperatorRequestFailed` in `scripts/database/operator-request-failed.ts`, `PreparationFailed` in `packages/sites-checkout/src/preparation-failed.ts`); nothing prints a failure by hand or sets `Runtime.errorReported` itself. An entry point whose exit code is a protocol passes its own `Runtime.Teardown` (`failClosedTeardown`: 0 on success, 2 otherwise, because `defaultTeardown` exits 0 for a bare `ShowHelp`); a subcommand that guards nothing shares that teardown and recovers its own failures, down to defects with `Effect.catchDefect`, so it ends with 0 (`syncCodeGraph` in `packages/claude-hooks/src/codegraph-sync.ts`). `@studio/claude-hooks` tests its command tree with `Command.runWith(command, { version })(args)`; a test gives a case its own standard I/O with `Effect.provideService(Stdio.Stdio, Stdio.make({ … }))`, since `strict-effect-provide` rejects `Effect.provide(Stdio.layerTest(…))` anywhere in tests, helpers included.
- **Browser components**: `@studio/ui/lib/component-programs.ts` runs a component's `ComponentProgram` (`Effect<void, never, AtomRegistry>`) with `Effect.runFork(program.pipe(Effect.provideService(AtomRegistry.AtomRegistry, pageRegistry)), { signal: handle.signal })`. `runFork` evaluates synchronously until the first async boundary, so `Effect.sync(() => event.preventDefault())` at the start of a program still cancels the browser default. Pass programs as values (`Effect.suspend(() => …)` when they read props at run time) and let children run them through `onEvent`; `mutate` (`atom-mutation.ts`) = `Effect.scoped` + `Atom.mount` + `Atom.set` + `Atom.getResult(…, { suspendOnWaiting: true })`.
- **Strict indexing**: `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on. Read indexes with `Array.head`/`Array.get`/`Record.get` and lift them with `Effect.fromOption` in generators; `Option.all([a, b])` turns two optional reads into one optional tuple.
- **Unsafe APIs**: `Semaphore.makeUnsafe` (the isolate-wide codec permit, taken only through `withCodecPermit`, which bounds the wait) and `Layer.makeMemoMapUnsafe` (the memo map shared by the runtime and the Effect HTTP handlers) are the remaining `*Unsafe` constructors, the permit at module scope and the memo map once per application in `createApplication`; each allocates state that must exist before any runtime does. Randomness always comes from the `SecureRandom` service, including the id of a reported defect (`src/app/http/defect-reporting.ts`), so `RequestServices` and the MCP caller's context carry it.
- **Option in generators**: `yield* option` does not type-check inside `Effect.gen` here; lift it with `yield* Effect.fromOption(option)` (fails with `NoSuchElementError`).

## Decision rules

| Need                               | Use                                                                                                                                                                                                                          | Not                                                                                                    |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Reusable effectful function        | `Effect.fn('Service.op')(function* …)`, or `Effect.fnUntraced` in hot paths                                                                                                                                                  | `(x) => Effect.gen(…)` wrappers                                                                        |
| Inline effect                      | `Effect.gen(function* …)`                                                                                                                                                                                                    | `pipe(Effect.flatMap…)` chains                                                                         |
| Service definition                 | `Context.Service<Self>()(id, { make })` or `Context.Service<Self, Port>()(id)` + `static layer`                                                                                                                              | `Context.Tag`, `Effect.Tag`, `Effect.Service`                                                          |
| Service with default value         | `Context.Reference<T>(id, { defaultValue })`                                                                                                                                                                                 | `FiberRef`                                                                                             |
| Typed error                        | `Schema.TaggedError<Self>()('Tag', fields)`                                                                                                                                                                                  | `new Error`, `throw`, string failures                                                                  |
| Error that wraps sub-causes        | `reason: Schema.Union([...])` + `Effect.catchReason(s)`                                                                                                                                                                      | a new error class per call site                                                                        |
| Catch all typed errors             | `Effect.catch`                                                                                                                                                                                                               | `Effect.catchAll` (v3)                                                                                 |
| Catch by tag                       | `Effect.catchTag('A', f)` / `catchTag(['A','B'], f)` / `catchTags({…})`                                                                                                                                                      | `if (e._tag === …)` in `Effect.catch`                                                                  |
| Error to value                     | `Effect.result` (gives `Result`), `Effect.exit`                                                                                                                                                                              | `Effect.either` (v3)                                                                                   |
| Pure fallible logic                | `Result.gen`, `Result.succeed`/`fail`                                                                                                                                                                                        | `Either`, exceptions                                                                                   |
| Untrusted input                    | `Schema.decodeUnknownEffect(S)` (or `…Result` in pure code); `Schema.decodeEffect(S)` when the input is already typed as `S.Encoded` (a `string` for `Schema.fromJsonString`)                                                | `JSON.parse`, `typeof`, casts                                                                          |
| JSON text                          | `Schema.fromJsonString(S)`                                                                                                                                                                                                   | `JSON.parse` / `JSON.stringify`                                                                        |
| Absence                            | `Option`, `Effect.fromNullishOr`, `Result.fromNullishOr`                                                                                                                                                                     | `null` checks (the nullable layout row fields are the documented exception, CONVENTIONS "Type safety") |
| Tagged-union branching             | `Match.value(x).pipe(Match.tag(…), Match.exhaustive)` or `Union.match`                                                                                                                                                       | non-exhaustive `if` chains                                                                             |
| Time                               | `DateTime.now`, `Clock`, `Duration`, `Effect.sleep`                                                                                                                                                                          | `Date.now()`, `setTimeout`                                                                             |
| Retry/repeat/poll                  | `Effect.retry(Schedule…)`, `Effect.repeat`, `Stream.fromEffectSchedule`                                                                                                                                                      | loops with sleeps                                                                                      |
| Batching lookups                   | `Request.Class` + `RequestResolver.make` + `Effect.request`                                                                                                                                                                  | hand-rolled DataLoader                                                                                 |
| Per-key resources (user, tenant)   | `LayerMap.Service`                                                                                                                                                                                                           | `Map<string, Runtime>`                                                                                 |
| Calling Effect from foreign code   | `ManagedRuntime.make(layer)` or `HttpRouter.toWebHandler` at module scope                                                                                                                                                    | `Effect.runPromise(effect.pipe(Effect.provide(...)))` per call when a layer is reused                  |
| Follow state across polls          | `Stream.paginate(first, poll)` returning `[[value], Option<next>]`; `Effect.sleep` inside `poll` paces it                                                                                                                    | `Stream.repeat` with mutable cursors                                                                   |
| Request-scoped context on a stream | `Stream.unwrap(Effect.map(open, (ctx) => Stream.provideContext(stream, ctx)))`                                                                                                                                               | providing context per element                                                                          |
| Fan-out events                     | `PubSub` + `Stream.fromSubscription`                                                                                                                                                                                         | ad-hoc listener arrays                                                                                 |
| Secrets                            | `Config.Redacted` / `Redacted.make`, read with `Redacted.value` at the edge                                                                                                                                                  | plain strings in logs                                                                                  |
| Random/crypto                      | `SecureRandom`, `Aead`, `Digest`, `Mac` (`effect/crypto`)                                                                                                                                                                    | `crypto.randomUUID`, `crypto.subtle`                                                                   |
| Browser↔server data                | `effect/rpc` (`RpcGroup`, `RpcClient`) + `AtomRpc`/`Reactivity`                                                                                                                                                              | `fetch` + hand-built JSON                                                                              |
| Invalidating queries               | one reactivity key per kind of change (`GENERATION_KEYS`, `FAVORITE_KEYS` in `studio-client.ts`); a query registers every key it shows (`SAVED_GENERATION_KEYS` in `studio-queries.ts`), a mutation invalidates only its own | one key for everything, which restarts unrelated live queries                                          |
| Type guards                        | `Predicate.*`, `Schema.is(S)`                                                                                                                                                                                                | hand-written `isRecord`                                                                                |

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

`Effect.fn` takes combinators as extra arguments, not `.pipe`:

```ts
// correct
const send = Effect.fn('Mailer.send')(function* (to: string) { … }, Effect.mapError(toMailerError));
// incorrect
const send = Effect.fn('Mailer.send')(function* (to: string) { … }).pipe(Effect.mapError(toMailerError));
```

Decode at the boundary, never cast:

```ts
// correct: typed SchemaError in the error channel (src/features/generations/api/bfl-responses.ts)
const acceptedSubmission = HttpIncomingMessage.schemaBodyJson(BflAcceptedSubmissionSchema);
// incorrect: unchecked cast
const body = (await request.json()) as { key: string };
```

Outbound wire shapes: return domain values from use cases and encode them at the boundary through a schema
(`Schema.encodeEffect(S)`, or `Schema.fromJsonString(S)` for JSON text). Verified in 4.1.4:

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
- An absent optional echoed in an answer stays absent (`Schema.optionalKey` on both sides, spread the input), never
  `null`.

Other anti-patterns:

- Wrapping a service method in another `Effect.gen` just to rename it; return the method directly.
- Calling `Effect.runPromise` inside an effect (nested runtimes lose interruption, tracing and services).
- `Effect.provide(layer)` deep inside library code; provide at the composition root or test boundary.
- `Effect.orDie` / `Effect.die` on expected failures; reserve defects for programmer errors at foreign boundaries.
- `Schema.Any` / `Schema.Unknown` for data you then inspect; model it.
- Accessors like `Service.method(...)` (v3 `Effect.Tag` proxies); use `yield* Service` or `Service.use(f)`.
- A generator that only looks up a service and calls it; use `Service.use((s) => s.op(x))` or `Service.useSync(f)`, and build a layer from a dependency with `Layer.effect(Tag, HttpClient.HttpClient.useSync((client) => new Adapter(client)))`.
- `null` from a port; adapters convert foreign `null` once (`Option.fromNullOr`) and ports return `Option`. Run an effect on an optional value with `Effect.transposeOption(Option.map(found, f))`, lift it into a guard with `Result.fromOption(found, onNone)`.
- `() => { return constant; }`; use `Function.constant(x)`, `Function.constTrue`, `constFalse`, `constNull`. Keep a lambda when the value must be read at call time (component props).

Adapter classes and generic functions (verified in 4.1.5):

- A multi-step operation of an adapter class is a traced field: `readonly markSubmitted = Effect.fn('SqlCompositions.markSubmitted')({ self: this }, function* (id, requestId, now) { … }, Effect.retry(…))`. `{ self: this }` binds `this` without a `this` parameter (which `eslint/max-params` would count). A one-step delegation stays a method that returns the effect.
- Field initializers only capture `this`, so they may read constructor-assigned fields at call time, but `perfectionist/sort-classes` orders a field after the fields it references, and public fields sort before private ones; a public operation that needs a private field moves to a module-level function that takes the dependency (`UserStorage`).
- `Effect.fn` loses a generator's type parameters unless the generator is annotated with `Effect.fn.Return<A, E, R>`; with the `{ self: this }` overload they are lost even when annotated, so generic operations are module-level `Effect.fn` functions.
- A deadline, scope or timeout that wraps every call is passed as an `Effect.fn` combinator (`Effect.scoped`, a curried `withDeadline(deadline)`, `Effect.ignore()` called with no arguments).
- Deadlines are `DateTime`s and budgets `Duration`s: `DateTime.addDuration(yield* DateTime.now, wait)`, `DateTime.distance(now, deadline)`, `Duration.isPositive`, `Duration.clamp`. A schedule's `now` metadata is epoch milliseconds; compare it through `DateTime.makeUnsafe(now)`.
- `Effect.matchEffect` only sees typed failures. Where a handler must always run (leaving a busy state), fold with `Effect.matchCauseEffect` and read the typed failure with `Cause.findErrorOption`: `Atom.getResult` resumes with `AsyncResult.toExit`, so a mutation's defect or interruption arrives as a cause, not a typed failure (`tracked-mutation.ts`, `causeFailureMessage`).
- `Effect.when(program, condition)` takes an effectful condition: `Effect.when(program, Effect.map(Atom.get(atom), Predicate.not(isBusy)))`.
- `Effect.repeat(effect, { schedule, times, until })` needs a concretely typed `until`; the generic `Function.identity` makes the result's error and requirements `unknown`, so pass `Function.identity<boolean>`.
- A choice the code makes is a `Schema.TaggedUnion` built where it is decided (`DeletionTargetSchema.cases.Group.make(…)`) and branched with the data-last `DeletionTargetSchema.match({ … })`, which is exhaustive. A read-only contract the Studio publishes may be one too, with its `_tag` on the wire (`StageDefinitionSchema` in `stage-catalog.ts`, the `compose_stage_catalog` output); an input a client sends stays a plain struct. The exception is an internal value that is never encoded or decoded, or a case that holds a union of Schema classes: it is a `Data.TaggedEnum` built with `Data.taggedEnum` (`SaveOutcome` in `save-outcome.ts`, a hand-written union because its `Written` case is empty; `JpegScanStep` in `image-header.ts`, `PageTopline` in `page-frame.tsx`), since a Schema constructor rebuilds a member value as the first union class whose fields it satisfies.
- A union whose discriminator is a stored column or a published field other than `_tag` is a `Schema.Union` of plain
  structs piped through `Schema.toTaggedUnion('kind')`, branched with its exhaustive data-last `.match({ … })`:
  listing rows (`ListingRowSchema` in `listing-rows.ts`, `rowCard`) and gallery cards (`GenerationCardSchema` in
  `gallery-views.ts`, `cardTitle` in `gallery-display.ts`, `cardDeletion` in `deletion-target.ts`). A stored body that
  omits the discriminator decodes it with `Schema.tagDefaultOmit('single')` (`ListedGenerationSchema`).
- A wire default belongs in the decoding schema, never `?? x` after decoding. A third-party value that may be absent or `null` decodes to an `Option` (`Schema.OptionFromOptionalNullOr(X)`, plus `withConstructorDefault(Effect.succeedNone)` so fakes can leave it out), so foreign `null` stops at the adapter; a constant the foreign wire needs is `Schema.Literal(x).pipe(Schema.withConstructorDefault(Effect.succeed(x)))` filled by `.make`, and a constant it omits is `Schema.tagDefaultOmit(x)`. A response is decoded straight into the domain value by a codec in the adapter (`api/`) derived from the domain schema: the domain holds `Schema.Option(X)` (constructor default none) and the codec overrides the field with `OptionFromOptionalNullOr(X)` (`mapFields(Struct.assign(…))`), renames the foreign keys with `encodeKeys({ bflId: 'id', pollingUrl: 'polling_url' })` and fills an omitted constant with `tagDefaultOmit` where the domain has `Schema.tag` (`BflAcceptedSubmissionSchema`, `BflObservationSchema`), so the domain never sees a foreign key name or `null`.

Lint interactions (`npm run check`):

- Answer every failure of a program in one place with `Effect.match({ onFailure, onSuccess: Function.identity })`, `Effect.matchEffect` or `Effect.catchTags`; `Effect.catch` handles one typed failure channel as a whole (the Promise lint rules that would misread it, `promise/valid-params` and `promise/prefer-await-to-then`, are off).
- `effecttsgo/missing-concurrency-option` requires an explicit `concurrency` on `Effect.forEach` and `Effect.all`, so `{ concurrency: 1 }` stays even though sequential is the default.
- `typescript/unbound-method` rejects point-free schema constructors (`Effect.map(uuid, IdentifierSchema.make)`); keep the lambda.

## Rules from the Effect audit

Each rule below failed or partly held in an audit against the installed Effect documentation (run by the [`effect-auditor`](../../agents/effect-auditor.md) agent) and was then fixed across the codebase. The mechanically detectable ones are enforced by house lint rules (`studio/no-detached-effect-run`, `no-effect-promise`, `no-catch-cause`, `no-inline-codec`, `no-fork-in-layer`, `no-encoded-failure-cause`, `no-unsafe-effect-apis`, `effect-fn-span-name`, `require-service-of`, `no-redundant-test-services`, `no-unscoped-atom-registry`, `require-child-process-force-kill`); this table records the documentation behind each one.

| Rule                                                                    | Effect documentation                                                                                                                                      | Where the Studio applies it                                                                                                                                                                                           |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A failure's `cause` never crosses a wire                                | `Schema.Defect`: an `Error` encodes to `name`, `message` and optional `cause`                                                                             | `ServerOnlyCause` in `failure-fields.ts`                                                                                                                                                                              |
| A field read from its own column never reaches `body` or a wire         | `SchemaGetter.omit`: a getter that always returns `None`, used to exclude a field during encoding; a schema built from the record's `fields` omits it too | `FavoritedAtFromColumn` and `GroupIdFromColumn` in `generation.ts`; `SubmittedGenerationSummarySchema` omits `favoritedAt` and adds `groupId` back as a plain field, since the generate tool reports a member's group |
| Run effects on the application runtime, also from foreign callbacks     | AGENTS.md "ManagedRuntime": build one runtime and use it wherever imperative execution is needed; `Effect.runPromiseWith`, `Stream.toReadableStreamWith`  | `file-responses.ts`, `buffered-range-source.ts`                                                                                                                                                                       |
| `Effect.promise` only for Promises that cannot reject                   | `Effect.promise`: "The Promise must not reject"                                                                                                           | `effect-boundary.ts` (`tryPromise` + `Cause.die`), `file-responses.ts`                                                                                                                                                |
| Report a defect before translating it                                   | `Effect.catchDefect`: report or translate defects at integration boundaries; `catchCause`: defects usually should not be recovered                        | `image-preview-renderer.ts`, `mcp-caller.ts`                                                                                                                                                                          |
| Build codecs once                                                       | Schema basics: reuse parsers instead of rebuilding them for every request                                                                                 | `encrypted-credential-vault.ts`, `form-bodies.ts`, `request-log.ts`                                                                                                                                                   |
| No background fiber in the shared runtime                               | `HttpRouter.toWebHandler` Gotchas: prefer request-local work over indefinite background execution                                                         | `domain-event-bus.ts`                                                                                                                                                                                                 |
| Bound waits on shared work                                              | `HttpRouter.toWebHandler` Gotchas: bound waits for shared work with request-local timeouts                                                                | `image-codec-permit.ts`                                                                                                                                                                                               |
| `provide` keeps a dependency private, `provideMerge` exposes it         | `Layer.provideMerge`: prefer `provide` when the dependency should stay private                                                                            | `application-layer.ts`                                                                                                                                                                                                |
| Read a service instead of an `*Unsafe` constructor                      | `SecureRandom.randomBytesUnsafe`: for where a service cannot be read; elsewhere use the service                                                           | `defect-reporting.ts`                                                                                                                                                                                                 |
| Span name matches the function name                                     | `Effect.fn` guide: "The name string should match the function name."                                                                                      | every `Effect.fn('Owner.name')`                                                                                                                                                                                       |
| `layerNoDeps` and `layer`; `Service.of` for literals                    | Layer composition guide; service guide: return an instance using `Service.of`                                                                             | use-case services, `draft-access.ts`, `stored-user-data.ts`                                                                                                                                                           |
| Tests release what they acquire and do not re-provide the test services | `AtomRegistry.layer` disposes its registry; `it.effect` runs with the test clock and console                                                              | `atom-mutation.test.ts`, `scoped-application.ts`                                                                                                                                                                      |
| Stopping a child process has a time limit                               | `ChildProcess` `KillOptions.forceKillAfter`: without it, termination waits for the process with no time limit                                             | `site-dev-server.ts`, `tool-run.ts` (`apps/browser-tests/`), `tool-run.ts` (`packages/sites-checkout/`)                                                                                                               |

Telemetry leaves the Worker through its logs: ChatGPT Sites exposes Worker logs only, and Cloudflare's tracing and OTLP export are configured on the Cloudflare account, which the platform owns. Each measured call therefore logs `studio_tool_call` or `studio_provider_call` with its outcome and `durationMs` when it ends (`recordCall` in `call-metrics.ts`), next to its `Metric` update. Spans (`Effect.fn`, `Effect.withSpan`) are not exported; they name the frames of Effect's stack traces. A new measurement follows the same shape: one log line per finished call, written by the request that made it.

## SQL records

Records live in D1 through `effect/sql`; the Worker opens a `D1Client` per request (`src/app/d1-database.ts`), tests an in-memory `SqliteClient` (`tests/helpers/memory-database.ts`), both with `SQL_NAMING` (`src/shared/api/database/sql-naming.ts`).

| Rule                                                         | Effect documentation                                                                                           | Where the Studio applies it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A `batch` is the atomic unit: D1 runs no transactions        | `D1Client.make`: transactions are not supported (they die); `batch` runs its statements as one atomic D1 batch | `SqlSchemaMigrator.apply` (a migration and its ledger row in one batch); `SqlGenerationGroups.start` (a generation joins a new group and the group record is stored, through `RecordDatabase.atomically`); `memoryDatabase` runs the same statements in one SQLite transaction                                                                                                                                                                                                                                                       |
| An atomic write to one row is one statement                  | `SqlClient` template statements; SQLite `ON CONFLICT … RETURNING`                                              | claim: `INSERT … ON CONFLICT DO NOTHING RETURNING`; save: the upsert's `WHERE generations.status <> 'Deleted' OR excluded.status = 'Deleted'` keeps tombstones and its `CASE` clears a tombstoned favorite (`sql-generations.ts`); favorite and unfavorite: one `UPDATE … RETURNING` each that refuses tombstones (`sql-generation-favorites.ts`); the save keeps `group_id` and an unlisted member (`sql-generations.ts`); compare-and-swap on the stored body, retried on `StorageConflictError` (`SqlCompositions.markSubmitted`) |
| Reads decode through the record's `Schema`                   | `SqlSchema.findAll`, `findOneOption`: encode the request, decode each row                                      | `sql-compositions.ts`, `sql-generations.ts`, `sql-generation-favorites.ts`, `sql-generation-groups.ts`, `sql-preview-dimensions.ts`, `encrypted-credential-vault.ts`                                                                                                                                                                                                                                                                                                                                                                 |
| A listing pages by keyset, newest first                      | `SqlSchema.findAll` with a `Schema.Option` request: the request is encoded before the query runs               | one index per listing order (migration `0006-newest-first-listings.ts`); `ORDER BY <time> DESC, draft_id DESC, request_id DESC LIMIT ROWS_PER_PAGE` (one row more than `PAGE_LIMIT` tells whether a next page exists), `rowsAfter` for the position after the cursor and `pageOf` for the page (`listing-rows.ts`); the cursor is an opaque `StringFromBase64Url` of the JSON position (`ListingCursorSchema` in `listing-cursor.ts`), decoded once with `Schema.decodeResult`                                                       |
| Reading the schema status writes nothing                     | None in Effect: SQLite and D1 list their tables in `sqlite_master`                                             | `SqlSchemaMigrator.hasLedger`; only `migrate` creates the ledger; `tests/app/d1-database.test.ts` reads the status of a fresh D1 database                                                                                                                                                                                                                                                                                                                                                                                            |
| A client built under `Effect.scoped` stays usable afterwards | None: an implementation fact of 4.1.5, where `D1Client.make` declares a scope but registers no finalizer       | `openD1Database`; `tests/app/d1-database.test.ts` guards the reliance against workerd                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## v3 to v4 pitfalls

| v3                                                                  | v4.1.5                                                                                                |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `Context.Tag`, `Context.GenericTag`, `Effect.Tag`, `Effect.Service` | `Context.Service<Self, Port>()(id)` or `Context.Service<Self>()(id, { make })`                        |
| `Effect.Service` `.Default`, `dependencies`                         | write `static readonly layer = Layer.effect(this, this.make)` + `Layer.provide`                       |
| `FiberRef`                                                          | `Context.Reference`, `References.*` (e.g. `References.MinimumLogLevel`)                               |
| `Either`, `Effect.either`                                           | `Result`, `Effect.result`                                                                             |
| `catchAll`, `catchAllCause`, `catchAllDefect`, `catchSome`          | `catch`, `catchCause`, `catchDefect`, `catchFilter`                                                   |
| `Effect.fork`, `Effect.forkDaemon`                                  | `Effect.forkChild`, `Effect.forkDetach`                                                               |
| `Layer.scoped`                                                      | `Layer.effect` (scope is handled; `Layer.scoped` no longer exists)                                    |
| `Runtime<R>`, `Runtime.runPromise(runtime)`                         | `ManagedRuntime.make(layer)`; `Runtime<R>` removed                                                    |
| `Schedule.intersect` / `union` / `andThen`                          | `Schedule.min([…])` / `Schedule.max([…])` / `Schedule.concat`                                         |
| `@effect/platform` `HttpClient`, `@effect/rpc`                      | `effect/http`, `effect/rpc` (beta-era `effect/unstable/*` paths are gone)                             |
| `@effect/experimental/Reactivity`                                   | `effect/reactivity` (`Reactivity`, `Atom`, `AtomRpc`)                                                 |
| `effect/TestClock`, `it.scoped`                                     | `effect/testing` `TestClock`; `it.effect` already provides `Scope`                                    |
| Schema `Literal('a','b')`, `Union(A, B)`                            | `Literals(['a','b'])`, `Union([A, B])`                                                                |
| Schema `filter`, `transform`, `parseJson`, `decodeUnknown`          | `check(makeFilter(…))`, `decodeTo(…, SchemaTransformation…)`, `fromJsonString`, `decodeUnknownEffect` |
| `Schema.optionalWith({ default })`                                  | `Schema.withDecodingDefault(Key)` / `withConstructorDefault`                                          |
| `JSONSchema.make`                                                   | `Schema.toJsonSchemaDocument`                                                                         |

Also: nested `Effect.provide` now reuses layers built by an enclosing provide; use `Layer.fresh` or `Effect.provide(layer, { local: true })` to opt out.

## SQL boolean columns

`Schema.BooleanFromBit` encodes `true`/`false` as `1`/`0` (`node_modules/effect/src/Schema.ts`); it is the encoding `Model.BooleanSqlite` uses. SQLite and D1 store no booleans, and whether a driver binds a JavaScript boolean depends on the runtime: `node:sqlite` of Node.js 26.0.0 refuses one, that of 26.13.1 binds it as 1 or 0. So a row is encoded through a column `Schema` before it reaches `sql.insert`, never bound as built: `RecordColumnsSchema` in `src/features/generations/api/generation-rows.ts` encodes every generation and group row (`is_listed` through `Schema.BooleanFromBit`) for claims, saves and grouping, and `tests/features/generations/api/generation-rows.test.ts` checks the encoded bits on any Node.js version.

## Cloudflare Workers notes

- `src/` never imports `@effect/platform-node`; use `FetchHttpClient.layer`, `*.layerWebCrypto`, Web streams.
- Build long-lived handlers (`HttpRouter.toWebHandler`) at module scope; layer construction must not need request-time I/O. Fibers started inside `fetch` capture that request's context (`HttpRouter.d.ts` Gotchas).
- The runtime keeps no background fiber: work that reacts to an event runs in the request that causes it (the domain event log is written at publish). Anything needing timers (`Logger.batched`, `LayerMap` idle TTL, periodic metric/trace exporters) is not used.
- Bound every wait on work other requests share with a request-local timeout (`HttpRouter.toWebHandler` Gotchas): the codec permit is taken through `withCodecPermit(busy)`, a scoped `takeScoped` under `Effect.timeoutOrElse`.
- Do not leave background fibers running after the response; prefer request-scoped work (`McpServer.layerHttpRequestScoped`, `runtime.runPromise(…, { signal: request.signal })`).
- `HttpServerRequest.schemaBodyForm` requires `FileSystem` and `Path`: not available on Workers. Decode `FormData` with `Schema.fromFormData` instead.

## Reference index

- [references/official-core.md](references/official-core.md): Effect, gen/fn, errors and reasons, services/layers, LayerMap, ManagedRuntime, Scope, concurrency, Schedule, Stream, time, Config/Redacted, observability.
- [references/official-schema.md](references/official-schema.md): Schema v4 structs, classes, tagged unions, brands, checks, transformations, JSON and form codecs, JSON Schema, TestSchema and property tests.
- [references/official-platform.md](references/official-platform.md): `effect/http`, `effect/rpc`, `effect/reactivity`, `effect/ai` MCP, `effect/crypto`, `effect/encoding`, testing utilities, Workers caveats.
- [references/community-patterns.md](references/community-patterns.md): production patterns from community codebases (service module shape, bindings as services, Workers runtime lifetimes, AtomRpc loop, testing, observability), translated to 4.1.5 names, each with a fit-for-Studio note.
- [references/community-sources.md](references/community-sources.md): annotated bibliography of the community guides and codebases, with versions and quality ratings.

Primary sources: `node_modules/effect/AGENTS.md`, `node_modules/effect/ai-docs/src/`, https://effect.website/docs/v4/, https://github.com/Effect-TS/effect/blob/main/MIGRATION.md, https://github.com/Effect-TS/effect/tree/main/migration.
