# Effect

## Writing effects

- Effectful code is written with `Effect.gen` and with `Effect.fn('Service.operation')` (traced) or `Effect.fnUntraced`, using `yield*`; a short combinator suffix (`.pipe(Effect.asVoid)`, `Effect.provide` at a boundary) is acceptable.
- Native constructs are permitted only where an external interface requires them: the Worker `fetch(request, env)` entry point, Cloudflare bindings, byte-level parsing of `Uint8Array`/`DataView`, and the Promise-based API of the R2 stand-in. Where such an interface needs a restricted construct, one single-purpose file holds it and the lint configuration of its package lifts only that construct for only that file, with the reason (`PACKAGE_EXEMPTIONS` in `packages/test-kit/vite.config.ts`: Effect's `Metric.MetricRegistry` is a native `Map` in `@microeinhundert/test-kit`, and the test PNG encoder needs synchronous deflate and CRC-32 from `node:zlib` in `@microeinhundert/test-kit/images`). Tests read what a run logged from Effect's `TestConsole` (`printedBy` of `@microeinhundert/test-kit`), never by spying on the global `console`.
- Configuration is read with `Config`; the request context provides the `ConfigProvider` over the request's bindings. A log entry's annotations carry ids, states and sizes. Unexpected failures are reported with `ErrorReporter.report`. Use cases announce state changes by publishing an event on their slice's domain event bus (`ConnectionEvents`, `GenerationEvents`), never by logging them.
- Tooling that parses a child process's output decodes its standard output only (the `stdout` of a tool-run helper), never the interleaved `all` stream.
- A static layer is named for its dependencies, as in Effect's guides: `layerNoDeps` while it still requires other services, `layer` once it requires none. The composition root wires `layerNoDeps` layers together.

## Failures and defects

- Pure, fallible domain logic returns `Result`, which a package lifts into an effect with `Effect.fromResult`, or with a helper of its own where it has one.
- Every failure is a value of a tagged error class and travels in the error channel; `house/failure-module-name` keeps every error class in a module named `<concern>-failures.ts`, never `-errors.ts`, and `house/no-module-scope-failure` has each failure built where a run fails, never once in a module constant. Application code never uses `Effect.die` or untagged `Error` for a failure a caller can meet. A defect is reserved for a programmer error: a foreign-API boundary that reports a crash, and a wiring invariant that correct composition cannot break (an MCP tool that runs without the caller middleware in `mcp-caller.ts`, an Effect UI page rendered without its root in `effect-ui-pages.ts`), each stated in a comment where it is raised.
- A failure's `cause` stays on the server. `FAILURE_FIELDS.cause` never encodes, so the message of a foreign error a failure wraps cannot reach a browser over RPC or ChatGPT over MCP, and a decoded failure carries none. A new failure class spreads `FAILURE_FIELDS` instead of declaring its own `cause`; whatever a client must learn goes into `message` or a typed `reason`.
- A defect is reported before it is translated. Typed failures are mapped with `Effect.mapError`, and a place that must turn a foreign crash into a typed failure uses `Effect.catchDefect` and reports the defect to `ErrorReporter` first (`reportDefect`, or `ErrorReporter.report` below the app layer).

## Codecs

- Codecs are built once. `Schema.decode*`, `Schema.encode*`, `Schema.is`, `Schema.fromJsonString` and similar constructors are called at module scope or in a factory that runs once per schema (`formDecoder`, `decodeQuery`), never inside a function that runs per request or per record.
  - The HTTP schema constructors (`HttpServerResponse.schemaJson`, `HttpServerRequest.schemaHeaders`, `HttpIncomingMessage.schemaBodyJson`, `HttpRouter.schemaParams` and the like) build their codec when called and take no factory: they are called at module scope only (`house/no-inline-codec`). `HttpServerRequest.schemaBodyFormJson(S)` builds the JSON field codec only when its result is applied to a field, so the module-scope constant is `schemaBodyFormJson(S)('field')`.
  - A codec is also rebuilt when it is a step of a `pipe` or `.pipe` (`json.pipe(Schema.decodeEffect(schema))`) or the function of an `Effect.flatMap` (`Effect.flatMap(Schema.decodeEffect(schema))`) inside a function, so those steps call a constant too.

## The application runtime

- The application runtime keeps no background fiber. Work that reacts to an event runs in the request that causes it: a domain event is logged by the bus when it is published, not by a subscriber fiber started with the runtime. Nothing in the runtime uses timers between requests (batched loggers, idle time-to-live, periodic exporters). A measurement leaves the Worker as a log line written when the measured call ends, because Worker logs are the only telemetry channel of the hosting platform.
  - `house/no-fork-in-layer` refuses a fork in a layer's own body, which is background work of the application. A fiber that serves a resource (the reader of a connection) is forked with `Effect.forkScoped` by the function that opens the resource, and a layer may call that function: the fiber ends with the resource's scope. That such a function forks nothing else is checked in review, since the syntax tree cannot tell the two apart.

## Limits that requests share

- A wait on something other requests share is bounded by the waiting request. A shared limit across requests is a fair permit line a project builds (permits, check interval, maximum wait and stale age; its `withPermit(busy)` fails with the caller's `busy` failure when the wait exceeds its limit), and a new shared limit gets its own line rather than a `Semaphore`, queue or lock (`house/no-semaphore-in-workers`, which a package that bundles into a Worker enables for `src/**`, reports `Semaphore.make` and `Semaphore.makeUnsafe`).
  - The waiting request checks on its own timer (`withPermit` repeats a check on `Schedule.spaced` until it ran the work, and runs the work once the request's ticket is among the first permits of the line, so requests take permits in arrival order and heading the line is the permit) and never waits to be woken by another request, since workerd drops a wake-up scheduled from another request's context once that request has answered.
  - An application-level test that runs such requests at once runs them on the live clock; the line's own unit tests drive it with `TestClock`.
