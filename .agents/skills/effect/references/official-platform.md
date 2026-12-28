# Platform modules (effect 4.2.2), from official sources

All modules below ship inside the `effect` package and are imported from subpaths (`effect/http`, `effect/rpc`, …). They are tagged `@stability unstable`: breaking changes may land in minor releases, so re-check signatures in `node_modules/effect/dist/<module>/*.d.ts` after every upgrade. Beta-era paths `effect/unstable/*` no longer exist ("no compatibility exports", MIGRATION.md). effect.website has no v4 guides for HTTP, RPC, reactivity or AI yet; the d.ts JSDoc and `ai-docs/src/50_http-client`, `51_http-server`, `71_ai` are the official references.

## Serving requests (all modules)

Source: `node_modules/effect/dist/http/HttpRouter.d.ts` (`toWebHandler` Gotchas), `dist/ai/McpServer.d.ts` (`layerHttp`, `layerHttpRequestScoped`)

- Build shared handlers once, at module scope (`HttpRouter.toWebHandler(appLayer)`).
- Prefer request-local effects to indefinite background work, and bound waits on shared work with request-local timeouts (`Effect.timeout`).
- A client abort interrupts the request's fiber: `HttpEffect.toWebHandlerWith` (under `HttpRouter.toWebHandler`) interrupts it when `request.signal` aborts. Every matched route handler is interruptible unless it is registered with `uninterruptible: true` (`HttpRouter.ts`); only the global middleware and the route-miss path run uninterruptibly. The RPC and MCP handlers run in separate fibers, which are interrupted when the request scope closes after the 499. An application serves every route from one `HttpRouter.toWebHandler` and keeps one route program wrapper at its effect boundary.
- Code that also runs outside Node.js never imports `@effect/platform-node`; use `FetchHttpClient.layer`, `*.layerWebCrypto`.
- `HttpServerRequest.schemaBodyForm` / `Multipart.toPersisted` need `FileSystem` + `Path`; where the platform has neither, decode `FormData` with `Schema.fromFormData` or stream the parts with `request.multipartStream` (`Multipart.makeChannel`). An application can do the latter: `Multipart.limitsServices` sets the limits, and the parser counts a part's headers against its size, so a limit of zero bytes rejects text parts too.

### On Cloudflare Workers

- Fibers started inside `fetch` capture that request's async context, hence the handler at module scope.
- Layer construction must not need request-time I/O; bindings come from `env` (or `cloudflare:workers` `env`).
- Transports are request-scoped. Shared fibers need a sync scheduler: `Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler('sync'))` provided to the app layer (JSDoc example).
- `request.signal` fires for a client abort only under the conditions of [Client abort](community-patterns.md#45-client-abort--interruption-streaming-keeps-the-scope), which an application meets by setting `enable_request_signal`. The Worker keeps the request alive with `waitUntil` until the request scope has closed (a global middleware finalizer on that scope).
- There is no `FileSystem` or `Path`, and no `@effect/platform-node` under `src/`.

## effect/http: client

Sources: `ai-docs/src/50_http-client/10_basics.ts`, `dist/http/HttpClient.d.ts`

- Service: `HttpClient.HttpClient`; implementation `FetchHttpClient.layer` (uses global `fetch`; override with `FetchHttpClient.Fetch` / `FetchHttpClient.RequestInit`).
- Configure once in a layer:

```ts
const makeProviderClient = Effect.gen(function* () {
  const httpClient = yield* HttpClient.HttpClient;

  return httpClient.pipe(HttpClient.mapRequest(flow(HttpClientRequest.prependUrl(BFL_URL), HttpClientRequest.acceptJson)), HttpClient.filterStatusOk, HttpClient.retryTransient({ schedule: Schedule.exponential(100), times: 3 }));
});
```

- Requests: `client.get(url, { urlParams, headers })`, `client.post`, `client.execute(request)`; build with `HttpClientRequest.post(url)`, `HttpClientRequest.bodyJson(value)` (effect, typed `HttpBodyError`) or `bodyJsonUnsafe`, `schemaBodyJson(S)`, `bodyFormData`, `bodyUint8Array`, `bodyStream`, `setHeader`, `bearerToken`, `setUrlParams`.
- Responses (verified 4.2.2 exports): `HttpClientResponse.schemaBodyJson(S)(response)`, `schemaBodyUrlParams` and `schemaHeaders` (re-exported from `HttpIncomingMessage`), `HttpClientResponse.schemaJson` (decodes `{ status, headers, body }`), `schemaNoBody`, `matchStatus(response, { '2xx': …, 404: …, orElse })` (exact statuses before classes; the handlers' return types are unified), `filterStatus`, `filterStatusOk`, `HttpClientResponse.stream(effect)`; response members `status`, `headers`, `json`, `text`, `arrayBuffer`, `formData` (effects typed with `HttpClientError`).
- Errors: `HttpClientError.HttpClientError` with reasons `TransportError`, `StatusCodeError`, `DecodeError`, `InvalidUrlError`, `EmptyBodyError`, `EncodeError`; `HttpClient.isTransientError`.
- Extras: `HttpClient.timeout`, `HttpClient.withRateLimiter`, `HttpClient.withCircuitBreaker`, `HttpClient.followRedirects`, `HttpClient.withScope`, `HttpClient.tap`, `HttpClient.TracerPropagationEnabled` (an application disables header propagation to third parties).
- Map to domain errors right after decoding: `Effect.mapError((cause) => new ProviderError({ cause }))`.
- Client-level policies: `client.pipe(HttpClient.transformResponse(Effect.mapError(toDomainError)), HttpClient.filterOrFail(predicate, (response) => domainError))` turns transport failures and refused responses (redirects, non-2xx) into the adapter's error before any body is read. A client that must vet redirects itself lets 3xx through its filter, and a redirect helper checks every `Location` against its URL policy, requests each hop in a scope forked with `Scope.fork` and closes it with `Scope.close` before the next hop, so only the final response stays open. Type a stored client as `HttpClient.HttpClient.With<E, Scope.Scope>`; `ReturnType` of a generic client factory loses `E`/`R` to `unknown`.
- `HttpClient.retryTransient({ schedule, times })` retries transient errors and responses (408, 429, 500, 502, 503, 504; `Retry-After` sets the minimum delay, which `times` does not bound: add `Schedule.while(HttpClient.retryAfterAtMost(max))` to the `schedule`) and ends with the last attempt's outcome, its response or its error, when retries run out. Apply it before `transformResponse(mapError)` so it still sees `HttpClientError`s, and only to idempotent calls, never to paid POSTs, with one exception: a paid API whose own SDKs retry the same failures (the Anthropic Messages API, whose SDKs retry 408, 429, 5xx, its overload status 529 and lost connections).
  - Errors and responses share one budget of `times` and one `schedule` (its JSDoc: "Transient responses and errors share one retry budget"; before 4.2.2 each had its own).
  - To retry a status outside that list as well, turn every retried status into a failure first (`HttpClient.filterStatus`) and pass `retryOn: 'errors-only'` with a `while`.
  - In `it.effect` its sleeps wait on `TestClock`; test it with `it.live` or by adjusting the clock.
- `HttpClient.timeout` stops at response headers; body reads and decoding outside it are not covered, so deadlines that must bound the whole exchange stay `Effect.timeoutOrElse` around the scoped call.
- Redaction: `Headers.CurrentRedactedNames` is a `Context.Reference` (defaults `authorization`, `cookie`, `set-cookie`, `x-api-key`; a custom list replaces them). An application provides `[...Headers.CurrentRedactedNames.defaultValue(), 'x-key']` in its outbound transport's `transformResponse`, the fiber where the client records span header attributes. Header values are plain strings, so unwrap a `Redacted` with `Redacted.value` only when building the header.
- Untrusted URLs: `Url.fromString(text)` (`effect/http`) returns `Result<URL, Cause.IllegalArgumentError>`; `Schema.URLFromString` is the schema form.

## effect/http: server pieces

Sources: `dist/http/HttpServerResponse.d.ts`, `HttpServerRequest.d.ts`, `HttpRouter.d.ts`, `HttpEffect.d.ts`, `ai-docs/src/51_http-server/*`

- Request (service `HttpServerRequest.HttpServerRequest`): `schemaBodyJson(S)`, `schemaBodyUrlParams(S)`, `schemaHeaders(S)`, `schemaCookies(S)`, `schemaSearchParams(S)`, `fromWeb(request)`, `toURL(request)`.
- Response: `HttpServerResponse.json(value)` (effect) / `jsonUnsafe`, `schemaJson(S)(value)`, `text`, `html`, `raw`, `uint8Array`, `stream`, `empty`, `redirect`, `file`/`fileWeb`; modifiers `setStatus`, `setHeader`, `setHeaders`, `setCookie`; convert with `HttpServerResponse.toWeb(response)` / `fromWeb`.
- Headers/URLs/cookies: `Headers.fromInput`, `Headers.get`, `Headers.set`, `Headers.parseRetryAfter`; `Url.fromString`, `Url.urlParams`; `UrlParams.getFirst`; `Cookies.*`; `Etag.layer`; `HttpStatus.fromLiteral('NotFound')` (404, typed as that number; the names are `HttpStatus.Literal`).
- Router: `HttpRouter.add(method, path, handler)`, `HttpRouter.addAll`, `HttpRouter.route`, `HttpRouter.params`, `HttpRouter.schemaPathParams(S)`, `HttpRouter.middleware`, `HttpRouter.cors`, `HttpRouter.prefixPath`, `HttpRouter.provideRequest(layer)`.
- To Web handler:
  - Layer-based: `const { handler, dispose } = HttpRouter.toWebHandler(AppLayer.pipe(Layer.provide(HttpServer.layerServices)))`.
  - Single effect: `HttpEffect.toWebHandler(effect, middleware?)`, `HttpEffect.toWebHandlerLayer(effect, layer)`, `HttpEffect.fromWebHandler`.
- Middleware: `HttpMiddleware.logger`, `HttpMiddleware.tracer`, `HttpMiddleware.cors`, `HttpMiddleware.compression`, `HttpMiddleware.xForwardedHeaders`.
- Errors: `HttpServerError.RouteNotFound`, `RequestParseError`, `ResponseError`, `HttpServerError.causeResponse`.
- An application's `effect/http` can serve every route, the MCP and RPC endpoints among them; the Effect UI pages are rendered on the server by `@effect/ui/html` (see the [`effect-ui`](../../effect-ui/SKILL.md) playbook). `effect/http-api` (`HttpApi`, `HttpApiBuilder`, `HttpApiTest`) is the schema-first alternative; the dependency policy prefers `effect/rpc` for browser data.

## effect/rpc

Sources: `dist/rpc/Rpc.d.ts`, `RpcGroup.d.ts`, `RpcServer.d.ts`, `RpcClient.d.ts`, `RpcTest.d.ts`, `RpcSerialization.d.ts`

Contract (shared, domain layer only needs `effect`):

```ts
export class AppRpcs extends RpcGroup.make(Rpc.make('ReadDraft', { payload: { draftId: DraftId }, success: Draft, error: AppFailure }), Rpc.make('WatchGeneration', { payload: { ref: GenerationRef }, success: GenerationStatus, stream: true })) {}
```

- `Rpc.make(tag, { payload, success, error, defect, stream, primaryKey })`; `payload` takes struct fields or a schema. Errors must be schemas, so they should be `Schema.TaggedError` classes (a reason to migrate off `Data.TaggedError`).
- Group: `RpcGroup.make(...rpcs)`, `.add`, `.merge`, `.omit`, `.prefix`, `.middleware(M)`, `.annotate`.
- Handlers: `AppRpcs.toLayer(Effect.gen(function* () { … return AppRpcs.of({ ReadDraft: …, WatchGeneration: … }) }))`; single handler `toLayerHandler(tag, handler)`; stream handlers return a `Stream`.
- Server, on Workers too: `RpcServer.layerHttp({ group, path: '/rpc', protocol: 'http' })` inside an `HttpRouter` app served by `HttpRouter.toWebHandler`; or `RpcServer.toHttpEffect(group)` + `HttpEffect.toWebHandler`. Provide `RpcSerialization.layerNdjson` (needed for streams over HTTP) or `layerJson`.
- Client: `RpcClient.make(group, { flatten })` with `RpcClient.layerProtocolHttp({ url: '/rpc' })` + `FetchHttpClient.layer` + same `RpcSerialization` layer. Calls: `client.ReadDraft({ draftId })`; flat client: `client('ReadDraft', payload)`. Client-only failure: `RpcClientError`.
- Middleware: `RpcMiddleware.Service` (server side) and `RpcMiddleware.layerClient` (client side, e.g. headers); `RpcClient.withHeaders`.
- Introspection: `OpenRpc` module.
- The path of the HTTP transport: `layerProtocolHttp({ url })` posts to `url` with a trailing slash (`/rpc` and `/rpc/` both → `/rpc/`), and a relative `url` resolves against `location` in the browser. The router takes `/rpc/` for a route `/rpc` by default; under `FindMyWay.strictConfig` it answers 404, so there the RPC route registers both paths.
- Handler fibers see the request fiber's context, merged over the one the handler was built with, which is how request services such as the caller reach handlers.
- Read in 4.1.4 and not rerun since _(unverified)_:
  - On Workers, a server per request: `Effect.flatten(RpcServer.toHttpEffect(Group))` with the handler and serialization layers provided `{ local: true }` forks the server into the request scope, so no fiber outlives the response.
  - NDJSON streams chunk by chunk through `HttpRouter.toWebHandler`; a stream handler can be a `Stream.paginate` whose step sleeps before the next poll.
  - Failures cross the wire as their schema; a defect's cause encodes through `Schema.Defect` as name and message without a stack.

## effect/reactivity

Sources: `dist/reactivity/AtomRpc.d.ts`, `Reactivity.d.ts`, `Atom.d.ts`, `AtomRegistry.d.ts`, `Hydration.d.ts`, `AsyncResult.d.ts`, MIGRATION.md (`@effect/experimental/Reactivity` → `effect/reactivity/Reactivity`)

An application here holds its client data in Effect UI's `Query.Service` and `Command.Service` over the `RpcClient` (SKILL.md, "Browser↔server data"), never in this module's atoms. The notes below are for reading the codebases that use them.

- `Reactivity` service (`Reactivity.layer`): key-based invalidation. `Reactivity.mutation(keys)(effect)` invalidates keys after success (not on failure); `Reactivity.query(keys)(effect)` → `Queue` of results rerun on invalidation; `Reactivity.stream(keys)(effect)` → `Stream`; `Reactivity.invalidate(keys)`.
- Atoms: `Atom.make(valueOrEffect)`, `Atom.family(key => atom)`, `Atom.fn(effectFn)` (writable result function), `Atom.runtime(layer)` (atoms with services), `Atom.keepAlive`, `Atom.setIdleTTL`, `Atom.withReactivity(keys)`, `Atom.serializable({ key, schema })`, `Atom.refresh`.
- `Atom.swr(atom, { staleTime })` returns the current result at once and, where its last success is older than `staleTime`, refreshes the source after the read. `revalidateOnMount: false` leaves out the refresh of the first read, and `revalidateOnFocus` with a `focusSignal` adds one when the signal changes. Apply it last, after `Atom.serializable` and `Atom.setIdleTTL`.
- Registry: `AtomRegistry.make()`; `registry.get(atom)`, `registry.mount(atom)` (returns unmount), `registry.subscribe(atom, f)` (returns unsubscribe), `registry.set`, `registry.refresh`, `registry.dispose()`.
- Results: `AsyncResult` (`initial`, `success`, `failure`, `waiting`; `AsyncResult.match`, `AsyncResult.builder`, `AsyncResult.getOrElse`, `isWaiting`).
- RPC binding:

```ts
export class AppClient extends AtomRpc.Service<AppClient>()('App/AppClient', {
  group: AppRpcs,
  protocol: RpcClient.layerProtocolHttp({ url: '/rpc' }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])),
}) {}

const draftAtom = AppClient.query('ReadDraft', { draftId }, { reactivityKeys: ['draft', draftId] });
const saveDraft = AppClient.mutation('UpdateDraft'); // registry.set(saveDraft, { payload, reactivityKeys: ['draft', draftId] })
```

- `query(tag, payload, { headers, reactivityKeys, staleTime, timeToLive, serializationKey })` → `Atom<AsyncResult<…>>` (streams → writable pull atom); `mutation(tag)` → `AtomResultFn` taking `{ payload, reactivityKeys, headers }`. `staleTime` puts `Atom.swr` round a query that is no stream, and `timeToLive` keeps the result after the last unmount.
- Hydration (server render → browser): mark atoms serializable (`serializationKey` on queries), then `Hydration.dehydrate(registry, { encodeInitialAs })` on the server and `Hydration.hydrate(registry, state)` in the browser; `Hydration.toValues` for JSON embedding.
- Seeding a query from the server without a refetch: `query(...)` with `serializationKey` is serializable. With a `staleTime` too it skips the run on mount while the hydrated result is fresh; without one it still runs on mount. Then wrap it with `Atom.serializable(query, { key, schema: AsyncResult.Schema({ success, error: Schema.Union([failures, RpcClientError]) }), skipInitialRun: true })` and cache it in an `Atom.family`. On the server do not read AtomRpc atoms (that builds the client layer); dehydrate a value atom with the same key and codec instead: `registry.get(Atom.make(AsyncResult.success(value)).pipe(Atom.serializable({ key, schema })))`, `Hydration.dehydrate(registry)`, `registry.dispose()`. In the browser `Hydration.hydrate(registry, state)` before subscribing. Registry nodes of serializable atoms are keyed by their key string.
- Mutations as Effects: `Atom.mount(m)` (scoped), `Atom.set(m, { payload, reactivityKeys })`, `Atom.getResult(m, { suspendOnWaiting: true })` waits for the call and its invalidations; `Atom.set(m, Atom.Reset)` clears it. `Atom.set`/`update`/`refresh`/`get` are Effects requiring `AtomRegistry`.
- Streams: `client.query` of a stream RPC is a pull atom (each write pulls the next chunk). For "latest value of a server stream" use `Client.runtime.atom(Stream.unwrap(Effect.map(Client.asEffect(), (client) => client('Tag', payload))))`; add `Atom.withReactivity(keys)` to restart it on invalidation. Its error channel adds `Cause.NoSuchElementError`.
- Reactivity keys: an array registers each string; a record `{ k: [id] }` registers `k` and `k:id`.

## effect/ai: MCP server, Tool, Toolkit

Sources: `dist/ai/McpServer.d.ts`, `McpTest.d.ts`, `Tool.d.ts`, `Toolkit.d.ts`, `ai-docs/src/71_ai/20_tools.ts`

- Tool: `Tool.make('Name', { description, parameters: Schema.Struct({…}), success, failure, failureMode: 'error' | 'return', dependencies: [CurrentUser] })`; no-arg tools may omit `parameters` (`Tool.EmptyParams`). Annotate with `.annotate(Tool.Title, '…')`, `Tool.Readonly`, `Tool.Destructive`, `Tool.Idempotent`, `Tool.OpenWorld`, `Tool.Meta` (e.g. `{ ui: { resourceUri } }` for ChatGPT app UIs). JSON Schema via `Tool.getJsonSchema`.
- Toolkit: `const Tools = Toolkit.make(A, B)`; handlers `Tools.toLayer(Effect.gen(… return Tools.of({ A: Effect.fn('Tools.A')(function* (params) { … }) })))`; `Toolkit.merge`.
- Server registration: `McpServer.toolkit(Tools)` (layer), `McpServer.resource({ uri, name, content })` (a resource whose `_meta` the host reads, such as the widget's `_meta.ui`, goes through `McpServer.addResource` with a `McpSchema.Resource` and its `ReadResourceResult`), `McpServer.prompt`, `McpServer.skill`, `McpServer.visibility`, `McpServer.elicit` (not with request-scoped transport).
- Transport on a long-lived host: `McpServer.layerHttp` (sessions, subscriptions, `allowedOrigins`, `allowSessionTermination`). On Workers and other serverless hosts: `McpServer.layerHttpRequestScoped({ name, version, path: '/mcp', protocols: [McpProtocol.v2026_07_28], registrations })`; it runs one server per POST with no background fibers and accepts only sessionless protocols.
- Protocol versions: `McpProtocol.v2024_11_05`, `v2025_03_26`, `v2025_06_18`, `v2025_11_25`, `v2026_07_28`.
- Per-request auth/user: `McpServer.middleware<{ provides: CurrentUser }>()((effect, { headers }) => …)`, provided with `Layer.provide(Auth.layer)` on the registrations; tools declare `dependencies: [CurrentUser]`.
- Errors: MCP errors extend `McpSchema.McpErrorBase`; `McpSchema` holds all protocol schemas (`CallToolResult`, `TextContent`, `ToolAnnotations`, …).
- How the request-scoped transport and the registrations behave. Read in 4.1.4 (`src/ai/McpServer.ts`, `internal/mcpRuntime.ts`) and rechecked on 4.2.2 only where a line says so; 4.2.2's `McpServer` also serves sessions (`layerHttp`, with `initialize`) beside `layerHttpRequestScoped`, so a line without a recheck is `_(unverified on 4.2.2)_`:
  - `layerHttpRequestScoped` accepts only stateless adapters; there is no `initialize`. HTTP admission (the 415, 406, 403 and 405 answers, the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` header checks and the 404 `MethodNotFound` are rechecked on 4.2.2) (shared with `layerHttp`): POST with `content-type: application/json` (else 415) and an `Accept` listing both `application/json` and `text/event-stream` (else 406); a request carrying an `Origin` header not in `allowedOrigins` gets a 403 with a JSON-RPC error as its body, even GET; other methods get an empty 405 with `Allow: POST`. A 2026-07-28 request must send `MCP-Protocol-Version`, `Mcp-Method` and, for `tools/call`, `prompts/get` and `resources/read` (the URI), `Mcp-Name` headers matching the body, plus `params._meta` with `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities` (else 400 JSON-RPC errors). Unknown methods answer 404 `MethodNotFound`.
  - Results gain `_meta['io.modelcontextprotocol/serverInfo']`, `resultType: 'complete'` and `isError: false`; `resources/list` adds `ttlMs`/`cacheScope`. Unknown tools are JSON-RPC `-32602` ("Tool 'x' not found"), not error results.
  - Toolkit registration (`registerToolkit(toolkit, { content })`): `structuredContent` is the success value encoded with `Schema.toCodecJson(success)`, the text content is its `JSON.stringify`, and `outputSchema` is published from the success schema.
    - A tool whose success encodes to a string publishes no `outputSchema`, sends no `structuredContent` and answers with one block of the plain text. A tool with a mapper in `content` leaves both out as well, and answers with the blocks its mapper returns.
    - A declared failure becomes an error result: the message of an `Error` that has one, else (and always under `failureMode: 'return'`) the encoded failure as JSON. Any other failure becomes an internal error, logged and without its text. Undecodable arguments become an error result with the Schema issue text.
    - `Tool.Strict` (`annotate(Tool.Strict, true)`) publishes `additionalProperties: false` and decodes with `onExcessProperty: 'error'`.
    - Annotations always publish all four hints. `OpenWorld` defaults to `true`; `Destructive`, where it is not set, is published as `false` for a `Tool.Readonly` tool and as `true` for any other.
  - Parameters must encode to an object-root JSON Schema: `Schema.Struct({})` fails registration; omit `parameters` (`Tool.EmptyParams`, published as `{ type: 'object', additionalProperties: false }` when strict).
  - `McpServer.McpServer.addTool({ tool: McpSchema.Tool, annotations, handle })` replaces a tool of the same name; `handle` may require only `McpRequestContext` and fail only with `InvalidParams`/`InternalError`, so request services reach it through middleware and `Effect.serviceOption`. There is no public Tool → `McpSchema.Tool` converter; build it from `Schema.toJsonSchemaDocument` and the annotations.
  - `McpServer.middleware<{ readonly provides: S }>()(fn, { global: true })` returns the `layerGlobal` layer directly; the function runs around every call (not list requests) with `options.target` (tool name) and `options.headers`. Services it reads per request become `HttpRouter.Request` requirements of the route layer, which `HttpRouter.toWebHandler`'s per-request context can satisfy; `HttpServerRequest` is supplied by the HTTP transport.
  - Inside handlers, `HttpServerRequest.toURL(request)` is built from the `host` header and returns an `Option<URL>` on 4.2.2 (`Option.none` for an invalid URL; the protocol comes from trusted proxy middleware, else from `originalUrl`); use `request.originalUrl` for the public origin (rechecked on 4.2.2).
- LLM clients (`LanguageModel`, `Chat`) need provider packages (`@effect/ai-openai`, …) not installed here.

## effect/crypto

Sources: `dist/crypto/*.d.ts`

- Layers: `Aead.layerWebCrypto` (requires `SecureRandom`), `SecureRandom.layerWebCrypto`, `Digest.layerWebCrypto`, `Mac.layerWebCrypto`, `Kdf.layerWebCrypto`, `Signature.layerWebCrypto`, `WebCrypto.layer`.
- AEAD: `Aead.key(Aead.aes256Gcm, bytes)` (also `aes128Gcm`, `chacha20Poly1305`, `xchacha20Poly1305`); service `Aead.Aead` with `generateKey`, `encrypt(key, plaintext, options)`, `decrypt(key, ciphertext, options)`; `Aead.fromCryptoKey`, `Aead.toBytes`.
- Randomness: `SecureRandom.SecureRandom` service (`randomBytes(n)`, `intBetween`, `shuffle`, `ulid`); unsafe sync helpers `SecureRandom.uuidV4Unsafe`, `uuidV7Unsafe`, `ulidUnsafe`, `randomBytesUnsafe`.
- Hash/MAC/KDF: `Digest.sha256` etc., `Mac.hmacSha256`, `Mac.timingSafeEqual`, `Kdf.hkdfSha256`, `Kdf.pbkdf2Sha256`.
- Errors: `CryptoError.CryptoError` with reasons `DecryptionFailed`, `InvalidKey`, `InvalidArgument`, `Unsupported`, `NotExtractable`.
- Schema keys: `Schema.AeadKey`, `Schema.AeadKeyFromBytes`, `Schema.MacKey`, … for decoding key material.

## effect/encoding

Sources: `dist/encoding/*.d.ts`, `ai-docs/src/03_stream/30_encoding.ts`

- `Base64.encode(bytesOrString)` → `string`; `Base64.decode(string)` → `Result<Uint8Array, EncodingError>`; `Base64.decodeString`. Same shape for `Base64Url` (+ `encodePadded`) and `Hex` (+ `Hex.random`).
- Streams: `Ndjson.decodeString`, `Ndjson.decodeSchemaString(S)()`, `Ndjson.encodeSchemaString(S)()` via `Stream.pipeThroughChannel`; `Sse.decode`, `Sse.decodeSchema`, `Sse.encode` for server-sent events; `SchemaBinary` (MsgPack-like).
- Also: `Csv`, `Yaml`, `Toml`, `Json5`, `Jsonc`, `Ini`, `Xml`, `Tar`, `Zip` modules.
- In schemas prefer `Schema.Uint8ArrayFromBase64`, `Schema.StringFromBase64`, `Schema.Uint8ArrayFromHex`. Request bodies that embed bytes encode through a body schema (`HttpClientRequest.schemaBodyJson(Body)(value)`, verified for BFL submissions) instead of calling `Base64.encode` by hand; never wrap `Base64.decode` in `Result.getOrThrow`.

## Testing

Sources: `node_modules/@effect/vitest/dist/index.d.ts`, `ai-docs/src/09_testing/*`, `dist/testing/*.d.ts`, `dist/rpc/RpcTest.d.ts`, `dist/ai/McpTest.d.ts`, https://effect.website/docs/v4/testing/testclock

- `@effect/vitest`: `it.effect(name, () => Effect.gen(…))` (provides `Scope` and test services: `TestClock`, `TestConsole`; v3 `it.scoped` is gone), `it.live` (real clock/console), `it.effect.each(cases)(name, fn)`, `it.effect.prop`, `it.prop`, `it.flakyTest`, `it.layer(layer)(…)` / top-level `layer(layer, { buildPerTest, memoMap, excludeTestServices, timeout })('suite', (it) => { … })` (layer shared across the block unless `buildPerTest`).
  - The `layer` `timeout` bounds only the layer's build and release hooks; slow work inside a test needs the test's own timeout (`it.effect(name, fn, timeout)`), or `describe(name, { timeout }, fn)` around the cases.
  - The `it` a `layer(…)` block passes has no `it.live`, and its tests run on the `TestClock`, so an `Effect.timeout` there never fires and a hang shows up as vitest's own timeout: a suite whose work runs on real time (a child process) passes `excludeTestServices: true` to its `layer(…)`, and a single statement in it is piped through `TestClock.withLive` under a `// Live clock: <why>` comment (`house/no-live-clock-in-effect-tests`).
  - Modifiers: `.skip`, `.only`, `.skipIf`, `.runIf`, and `.fails`, which `house/no-expected-failure` reports: it logs the failure it expects as an `ERROR` in a run that passes. Assert a known bug as the code behaves today.
- Assertions: `assert` from `@effect/vitest`; `@effect/vitest/utils`: `assertSuccess`, `assertFailure`, `assertExitSuccess`, `assertExitFailure`, `assertSome`, `assertNone`, `assertEquals`, `deepStrictEqual`, `strictEqual`, `assertTrue`, `assertInclude`, `throws`.
- `TestClock` (`effect/testing`): `TestClock.adjust(Duration.minutes(1))`, `TestClock.setTime`, `TestClock.withLive`, `TestClock.layer()`. Fork the sleeping effect first (`Effect.forkChild`), then adjust, then `Fiber.join`.
- `TestConsole`: `TestConsole.logLines`, `TestConsole.errorLines`, `TestConsole.layer`.
- `TestSchema.Asserts`: see `official-schema.md`.
- `RpcTest.makeClient(group, { flatten })`: in-memory client over the real server machinery without serialization; needs the group's handler layer (`Group.toLayer(…)`) and a `Scope` (provided by `it.effect`).
- `McpTest.makeClient(registrations, { protocols: [McpProtocol.v2026_07_28] })`: in-memory MCP client (`client.listTools`, `client.callTool`, `client.readResource`, `client.getPrompt`); needs a `Scope` (`it.effect`). It skips HTTP, so no `HttpServerRequest` and no transport admission: a test can list contracts with it and call tools over HTTP.
- `HttpApiTest.groups(Api, ['users'])` for `effect/http-api`; `HttpServer.layerTestClient` / `HttpServer.makeTestClient` for router tests.
- Error assertions: `const error = yield* effect.pipe(Effect.flip)` then `assert.strictEqual(error._tag, 'NotFound')`.
