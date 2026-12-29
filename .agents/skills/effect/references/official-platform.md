# Platform modules: HTTP, RPC, MCP and cryptography

Traps read in the source of effect 4.2.2 or probed on it, unless a section says otherwise. The modules are `@stability unstable`, so check a signature in `node_modules/effect/dist/<module>/*.d.ts` and this file again after an upgrade. The basic forms are in `node_modules/effect/ai-docs/src/` (`50_http-client`, `51_http-server`, `71_ai`); RPC has no guide, so its JSDoc is the reference.

## Serving requests

- Build a router's handler once, at module scope (`HttpRouter.toWebHandler`), from layers that need nothing of a request.
- A client's abort interrupts the request's fiber, also in the middle of a write. Register a route that is one write as `uninterruptible: true`; where a route calls a provider first, wrap the write step alone in `Effect.uninterruptible`. RPC and MCP handlers run in fibers of their own, which end with the request's scope.
- `HttpServerRequest.schemaBodyForm` and `Multipart.toPersisted` need `FileSystem` and `Path`. Without them, read `request.multipartStream`, or decode `FormData` with a schema. The multipart parser counts a part's headers against its size, so a limit of zero bytes refuses text parts too.
- `HttpServerRequest.toURL` builds from the `host` header; read `request.originalUrl` for the public origin.
- Code that also runs outside Node.js never imports `@effect/platform-node`; use `FetchHttpClient.layer` and `*.layerWebCrypto`.

## HTTP clients

- `HttpClient.withScope` gives an `HttpClient.With<HttpClientError, Scope>`, not an `HttpClient`, so a helper that takes a scoped client names that type. `ReturnType` of a generic client factory loses its error and services to `unknown`.
- `HttpClient.timeout` ends at the response's headers. A deadline over the whole exchange is `Effect.timeoutOrElse` around the scoped call.
- **`HttpClient.retryTransient`** retries errors and the statuses 408, 429, 500, 502, 503 and 504 on one shared budget of `times`.
  - Put it before a step that maps errors, so that it still sees an `HttpClientError`.
  - Use it for idempotent calls only, never for a paid `POST`, except where the provider's own SDK retries the same failures, as Anthropic's does.
  - `Retry-After` sets the minimum delay without a bound; add `Schedule.while(HttpClient.retryAfterAtMost(max))`.
  - To retry another status, fail on it first (`HttpClient.filterStatus`) and pass `retryOn: 'errors-only'`.
- Turn refused responses into the adapter's own error in the client (`HttpClient.filterOrFail`), before any body is read.
- `Headers.CurrentRedactedNames` lists the headers a trace hides; a list of your own replaces the defaults, so spread `defaultValue()` into it.
- A client that vets redirects itself lets 3xx through its filter and requests each hop in a scope it closes before the next.

## RPC

- Browser and server data goes over `effect/rpc`, not hand-built JSON. Errors are schemas, one union per procedure.
- `RpcClient.layerProtocolHttp({ url })` posts to `url` with a trailing slash. The router takes `/rpc/` for `/rpc` by default and answers 404 under `FindMyWay.strictConfig`, where the route registers both.
- A stream over HTTP needs `RpcSerialization.layerNdjson`.
- A handler's fiber sees the request's context merged over the one it was built with, which is how the caller's services reach it.

## MCP servers

Read in 4.1.4. On 4.2.2 the default of `Destructive` was seen again in the source; probe the rest before you rely on it.

- `McpServer.layerHttp` keeps sessions; `layerHttpRequestScoped` runs one server per `POST` without background fibers and takes sessionless protocols alone.
- Parameters encode to an object: `Schema.Struct({})` fails the registration, so leave `parameters` out for a tool without any.
- A tool whose success encodes to a string, or that maps its content, sends no `structuredContent` and publishes no `outputSchema`. One that answers with images or resource links goes through `McpServer.McpServer`'s `addTool`.
- `OpenWorld` is published as `true` unless it is set, and `Destructive` as `true` for any tool that is not `Readonly`. `Tool.Strict` refuses unknown keys.
- A declared failure becomes an error result with its message; any other becomes an internal error without its text.

## Cryptography and encodings

- Randomness, digests and MACs are the services of `effect/crypto`, provided with their `layerWebCrypto`; `Aead.layerWebCrypto` requires `SecureRandom`. `Mac.timingSafeEqual` returns early on unequal lengths, so compare digests of the two values.
- Bytes in a body go through a schema (`Schema.Uint8ArrayFromBase64`), not a `Base64.encode` by hand.

## SQL

No workspace uses `effect/sql` yet. A boolean column goes through `Schema.BooleanFromBit`: `node:sqlite` of Node.js 26.0.0 refuses a JavaScript boolean, and that of 26.13.1 binds it as 1 or 0.
